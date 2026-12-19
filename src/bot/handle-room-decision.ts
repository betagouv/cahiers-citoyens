import type { SettledStatus } from "../lib/bot-api/room-request";
import type { MembershipResult } from "../lib/tchap-account";
import type { BotDeps } from "./bot-deps";
import type { BotAction } from "./decide";
import type { RoomSession } from "./handle-invites";
import { threadReply } from "../lib/page-report/action-reply";
import { type RoomPrompt, parseRoomPrompt, roomLabel } from "./room-prompt";
import { errorMessage, sendReply } from "./respond";

type DecisionAction = Extract<BotAction, { kind: "room-decision" }>;

// Où mène la décision de l'admin, selon ce que répond le serveur.
const SETTLED: Record<
  DecisionAction["decision"],
  Record<MembershipResult, SettledStatus>
> = {
  accept: { done: "accepted", gone: "expired" },
  refuse: { done: "refused", gone: "expired" },
};

type Outcome =
  | { kind: "settled"; status: SettledStatus }
  // La demande était déjà tranchée : rien ne change.
  | { kind: "already"; status: SettledStatus }
  | { kind: "failed" }
  // Un worker plus récent a pris la main : il reprend la décision.
  | { kind: "superseded" };

// Le même bouton posé sur un autre message est ignoré sans réponse.
async function readPrompt(
  { roomId, promptEventId }: DecisionAction,
  botUserId: string,
  deps: BotDeps,
): Promise<RoomPrompt | undefined> {
  try {
    return parseRoomPrompt(
      await deps.fetchEvent(roomId, promptEventId),
      botUserId,
    );
  } catch (error) {
    deps.log({ event: "bot.lookup-failed", error: errorMessage(error) });
    return undefined;
  }
}

// Rejoint ou refuse, puis inscrit l'issue. Une erreur de l'API du site fait
// échouer le cycle : le lot rejoué reprend la décision, et rejoindre ou
// refuser de nouveau ne change rien.
async function settle(
  action: DecisionAction,
  prompt: RoomPrompt,
  { rooms }: RoomSession,
  deps: BotDeps,
): Promise<Outcome> {
  const change = action.decision === "accept" ? deps.join : deps.leave;
  let result: MembershipResult;
  try {
    result = await change(prompt.roomId);
  } catch (error) {
    deps.log({
      event: "bot.room-decision-failed",
      room: prompt.roomId,
      error: errorMessage(error),
    });
    return { kind: "failed" };
  }
  const status = SETTLED[action.decision][result];
  if (
    status === "accepted" &&
    (await rooms.allow(prompt.roomId, action.admin)) === "superseded"
  ) {
    return { kind: "superseded" };
  }
  const tracked = await rooms.track({
    status,
    roomId: prompt.roomId,
    inviter: prompt.inviter,
    decidedBy: action.admin,
  });
  return tracked === "superseded"
    ? { kind: "superseded" }
    : { kind: "settled", status };
}

function settledText(status: SettledStatus, room: string): string {
  switch (status) {
    case "accepted":
      return `C’est fait : j’ai rejoint le salon ${room}.`;
    case "refused":
      return `C’est noté : j’ai refusé l’invitation dans le salon ${room}.`;
    case "expired":
      return `L’invitation dans le salon ${room} n’existe plus. Je n’ai rien fait.`;
  }
}

function alreadyText(status: SettledStatus): string {
  switch (status) {
    case "accepted":
      return "Cette invitation a déjà été acceptée.";
    case "refused":
      return "Cette invitation a déjà été refusée.";
    case "expired":
      return "Cette invitation n’existe plus.";
  }
}

export const DECISION_FAILED_TEXT =
  "Je n’ai pas pu le faire. Réessayez dans un moment : retirez votre réaction, puis remettez-la.";

function replyText(
  outcome: Exclude<Outcome, { kind: "superseded" }>,
  prompt: RoomPrompt,
): string {
  switch (outcome.kind) {
    case "settled":
      return settledText(outcome.status, roomLabel(prompt.name, prompt.roomId));
    case "already":
      return alreadyText(outcome.status);
    case "failed":
      return DECISION_FAILED_TEXT;
  }
}

// Un admin a cliqué sur ✅ ou ❌ sous une demande de l'assistant. Seul son
// compte l'autorise, quel que soit le salon : `decide` l'a vérifié. La
// réponse part dans le fil de la demande.
export async function handleRoomDecision(
  action: DecisionAction,
  botUserId: string,
  session: RoomSession,
  deps: BotDeps,
): Promise<void> {
  const prompt = await readPrompt(action, botUserId, deps);
  if (prompt === undefined) return;
  const previous = session.rooms.status(prompt.roomId);
  const outcome: Outcome =
    previous === undefined || previous === "pending"
      ? await settle(action, prompt, session, deps)
      : { kind: "already", status: previous };
  if (outcome.kind === "superseded") return;
  await sendReply(
    action.roomId,
    threadReply(
      replyText(outcome, prompt),
      prompt.eventId,
      action.reactionEventId,
    ),
    `room-decision-${action.reactionEventId}`,
    deps,
  );
}
