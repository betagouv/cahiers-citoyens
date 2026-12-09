import type { BotAskOutcome, BotDeps } from "./bot-deps";
import type { BotAction } from "./decide";
import { threadReply } from "./page-action";
import { sendReply } from "./respond";
import { truncate } from "./truncate";

type AskAction = Extract<BotAction, { kind: "ask" }>;

// Assez court pour se lire dans Tchap.
export const MAX_ANSWER_LENGTH = 3000;
// Chaque paramètre du journal tient en 1000 caractères (contrat de l'API).
const MAX_QUESTION_LENGTH = 500;
const MAX_PARAM_LENGTH = 1000;

export const ASK_FAILED_REPLY =
  "Je n’ai pas pu répondre à cette question. Réessayez dans un moment, ou reformulez-la.";

export const ASK_UNCONFIGURED_REPLY =
  "Je ne peux pas encore répondre aux questions : l’accès au modèle de langue n’est pas configuré.";

function replyOf(outcome: BotAskOutcome): string {
  switch (outcome.status) {
    case "answered":
      return truncate(outcome.answer, MAX_ANSWER_LENGTH);
    case "failed":
      return ASK_FAILED_REPLY;
    case "unconfigured":
      return ASK_UNCONFIGURED_REPLY;
  }
}

function auditParams(
  { inReplyTo, question }: AskAction,
  outcome: BotAskOutcome,
): Record<string, string> {
  const queries = "queries" in outcome ? outcome.queries : [];
  return {
    eventId: inReplyTo,
    question: truncate(question, MAX_QUESTION_LENGTH),
    queries: truncate(queries.join("\n\n"), MAX_PARAM_LENGTH),
    ...(outcome.status === "failed"
      ? { error: truncate(outcome.error, MAX_PARAM_LENGTH) }
      : {}),
  };
}

// Une question sur la base : le modèle interroge la base en lecture seule,
// sa réponse part dans le fil, puis le journal garde la question et le SQL.
export async function handleAsk(
  action: AskAction,
  deps: BotDeps,
): Promise<void> {
  const { roomId, inReplyTo: eventId } = action;
  const outcome = await deps.ask(action.question);
  if (outcome.status === "failed") {
    deps.log({ event: "bot.ask-failed", error: outcome.error });
  }
  const sent = await sendReply(
    roomId,
    threadReply(replyOf(outcome), action.threadRootId, eventId),
    `reply-${eventId}`,
    deps,
  );
  const params = auditParams(action, outcome);
  await deps.recordAudit({
    matrixUser: action.sender,
    room: roomId,
    tool: "ask",
    params:
      sent.status === "failed"
        ? { ...params, error: truncate(sent.error, MAX_PARAM_LENGTH) }
        : params,
    outcome: sent.status === "failed" ? "failed" : outcome.status,
  });
}
