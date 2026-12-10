import type { BotDeps } from "./bot-deps";
import { type DecideContext, decide } from "./decide";
import { handleFollowUp } from "./handle-ask";
import { handleButton } from "./handle-button";
import { type PendingDelivery, handleDelivery } from "./handle-delivery";
import { handleMention } from "./handle-mention";
import type { SyncBatch } from "./matrix-sync";
import { checkPendingDeliveries } from "./pending-deliveries";
import { errorMessage } from "./respond";

export type BotSettings = Omit<DecideContext, "botUserId">;

const MIN_BACKOFF_MS = 5_000;
const MAX_BACKOFF_MS = 60_000;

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

async function handleBatch(
  batch: SyncBatch,
  context: DecideContext,
  pending: PendingDelivery[],
  deps: BotDeps,
): Promise<string> {
  await joinInvited(batch, context.roomIds, deps);
  for (const event of batch.events) {
    const action = decide(event, context);
    switch (action.kind) {
      case "ignore":
        break;
      case "reply":
      case "command":
      case "ask":
        await handleMention(action, context.botUserId, deps);
        break;
      case "follow-up":
        await handleFollowUp(action, context.botUserId, deps);
        break;
      case "button":
        await handleButton(action, context.botUserId, deps);
        break;
      case "delivery":
        await handleDelivery(action, context.botUserId, pending, deps);
        break;
    }
  }
  // Le jeton n'avance qu'une fois le lot traité : un arrêt en cours de lot le
  // fait rejouer, sans perdre d'événement.
  await deps.writeSyncToken(batch.nextBatch);
  return batch.nextBatch;
}

// Premier démarrage : on prend le jeton courant sans répondre à l'historique.
async function firstSync(
  context: DecideContext,
  deps: BotDeps,
): Promise<string> {
  const batch = await deps.sync(undefined);
  return handleBatch({ ...batch, events: [] }, context, [], deps);
}

export async function runBot(
  settings: BotSettings,
  deps: BotDeps,
): Promise<void> {
  const botUserId = await deps.whoAmI();
  deps.log({ event: "bot.started", user: botUserId });
  const context = { ...settings, botUserId };
  let token = (await deps.readSyncToken()) ?? (await firstSync(context, deps));
  let backoffMs = MIN_BACKOFF_MS;
  // Dépôts reçus dont le rapport est attendu, relus après chaque lot.
  const pending: PendingDelivery[] = [];
  while (!deps.shouldStop()) {
    try {
      token = await handleBatch(await deps.sync(token), context, pending, deps);
      await checkPendingDeliveries(pending, deps);
      backoffMs = MIN_BACKOFF_MS;
    } catch (error) {
      deps.log({ event: "bot.cycle-failed", error: errorMessage(error) });
      await deps.sleep(backoffMs);
      backoffMs = Math.min(backoffMs * 2, MAX_BACKOFF_MS);
    }
  }
}
