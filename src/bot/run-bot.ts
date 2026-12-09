import type { TchapMessageContent } from "../lib/tchap";
import type { AuditRow } from "./bot-audit";
import { type BotAction, type DecideContext, decide } from "./decide";
import type { RoomMessage, SyncBatch } from "./matrix-sync";

export type BotEvent =
  | { event: "bot.started"; user: string }
  | { event: "bot.cycle-failed"; error: string }
  | { event: "bot.join-failed"; error: string }
  | { event: "bot.reply-failed"; error: string }
  | { event: "bot.typing-failed"; error: string }
  | { event: "bot.react-failed"; error: string };

export interface BotDeps {
  whoAmI(): Promise<string>;
  sync(since: string | undefined): Promise<SyncBatch>;
  join(roomId: string): Promise<void>;
  typing(roomId: string, userId: string, on: boolean): Promise<void>;
  react(
    roomId: string,
    eventId: string,
    key: string,
    txnId: string,
  ): Promise<void>;
  send(
    roomId: string,
    content: TchapMessageContent,
    txnId: string,
  ): Promise<void>;
  readSyncToken(): Promise<string | undefined>;
  writeSyncToken(token: string): Promise<void>;
  recordAudit(row: AuditRow): Promise<void>;
  sleep(ms: number): Promise<void>;
  log(line: BotEvent): void;
  shouldStop(): boolean;
}

const MIN_BACKOFF_MS = 5_000;
const MAX_BACKOFF_MS = 60_000;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// Un échec est journalisé sans faire échouer le cycle, qui ne doit pas rester
// bloqué sur une invitation : le salon se rejoint alors par une nouvelle invitation.
async function joinInvited(
  batch: SyncBatch,
  roomIds: ReadonlySet<string>,
  deps: BotDeps,
): Promise<void> {
  for (const roomId of batch.invitedRoomIds.filter((id) => roomIds.has(id))) {
    try {
      await deps.join(roomId);
    } catch (error) {
      deps.log({ event: "bot.join-failed", error: errorMessage(error) });
    }
  }
}

// Confort d'affichage seulement : un échec n'empêche ni l'envoi ni le journal.
async function bestEffort(
  task: () => Promise<void>,
  failure: "bot.typing-failed" | "bot.react-failed",
  deps: BotDeps,
): Promise<void> {
  try {
    await task();
  } catch (error) {
    deps.log({ event: failure, error: errorMessage(error) });
  }
}

async function reply(
  message: RoomMessage,
  action: Extract<BotAction, { kind: "reply" }>,
  botUserId: string,
  deps: BotDeps,
): Promise<void> {
  const params: Record<string, string> = { eventId: message.eventId };
  let outcome = "replied";
  const { roomId, eventId } = message;
  // Même identifiant à chaque passage : un lot rejoué ne double pas la réaction.
  await bestEffort(
    () => deps.react(roomId, eventId, "👀", `react-${eventId}`),
    "bot.react-failed",
    deps,
  );
  await bestEffort(
    () => deps.typing(roomId, botUserId, true),
    "bot.typing-failed",
    deps,
  );
  try {
    // Identifiant de transaction tiré du message : si le lot est rejoué après
    // un redémarrage, Matrix reconnaît l'envoi et ne le duplique pas.
    await deps.send(
      message.roomId,
      {
        msgtype: "m.text",
        body: action.text,
        "m.relates_to": {
          rel_type: "m.thread",
          event_id: action.threadRootId,
          is_falling_back: true,
          "m.in_reply_to": { event_id: action.inReplyTo },
        },
      },
      `reply-${message.eventId}`,
    );
  } catch (error) {
    outcome = "failed";
    params.error = errorMessage(error);
    deps.log({ event: "bot.reply-failed", error: params.error });
  }
  await bestEffort(
    () => deps.typing(roomId, botUserId, false),
    "bot.typing-failed",
    deps,
  );
  await deps.recordAudit({
    matrixUser: message.sender,
    room: message.roomId,
    tool: "mention",
    params,
    outcome,
  });
}

async function handleBatch(
  batch: SyncBatch,
  context: DecideContext,
  deps: BotDeps,
): Promise<string> {
  await joinInvited(batch, context.roomIds, deps);
  for (const message of batch.messages) {
    const action = decide(message, context);
    switch (action.kind) {
      case "ignore":
        break;
      case "reply":
        await reply(message, action, context.botUserId, deps);
        break;
    }
  }
  // Le jeton n'avance qu'une fois le lot traité : un arrêt en cours de lot le
  // fait rejouer, sans perdre de message.
  await deps.writeSyncToken(batch.nextBatch);
  return batch.nextBatch;
}

// Premier démarrage : on prend le jeton courant sans répondre à l'historique.
async function firstSync(
  context: DecideContext,
  deps: BotDeps,
): Promise<string> {
  const batch = await deps.sync(undefined);
  return handleBatch({ ...batch, messages: [] }, context, deps);
}

export async function runBot(
  roomIds: ReadonlySet<string>,
  deps: BotDeps,
): Promise<void> {
  const botUserId = await deps.whoAmI();
  deps.log({ event: "bot.started", user: botUserId });
  const context = { botUserId, roomIds };
  let token = (await deps.readSyncToken()) ?? (await firstSync(context, deps));
  let backoffMs = MIN_BACKOFF_MS;
  while (!deps.shouldStop()) {
    try {
      token = await handleBatch(await deps.sync(token), context, deps);
      backoffMs = MIN_BACKOFF_MS;
    } catch (error) {
      deps.log({ event: "bot.cycle-failed", error: errorMessage(error) });
      await deps.sleep(backoffMs);
      backoffMs = Math.min(backoffMs * 2, MAX_BACKOFF_MS);
    }
  }
}
