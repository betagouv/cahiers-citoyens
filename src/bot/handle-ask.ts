import type { FetchedEvent } from "../lib/tchap-account";
import type { ConversationTurn } from "./agent/ask-database";
import type { BotAskOutcome, BotDeps } from "./bot-deps";
import type { BotAction } from "./decide";
import { type FormattedText, formatMarkdown } from "./markdown-message";
import { conversationReply } from "../lib/page-report/action-reply";
import { acknowledged, errorMessage, sendReply } from "./respond";
import { richMessage } from "./rich-message";
import { senderFirstName } from "./sender-name";
import { outsideThreads, questionHistory } from "./thread-history";
import { truncate } from "./truncate";

type AskAction = Extract<BotAction, { kind: "ask" }>;
type FollowUpAction = Extract<BotAction, { kind: "follow-up" }>;

// Assez court pour se lire dans Tchap.
export const MAX_ANSWER_LENGTH = 3000;
// Chaque paramètre du journal tient en 1000 caractères (contrat de l'API).
const MAX_QUESTION_LENGTH = 500;
const MAX_PARAM_LENGTH = 1000;

export const ASK_FAILED_REPLY = richMessage(
  ["Désolé, je n’ai pas pu répondre à cette question."],
  ["Réessayez dans un moment, ou reformulez-la."],
);

export const ASK_UNCONFIGURED_REPLY = richMessage(
  ["Je ne peux pas encore répondre aux questions."],
  ["L’accès au modèle de langue n’est pas configuré."],
);

// La réponse du modèle est en Markdown ; les messages fixes, déjà mis en page.
function replyOf(outcome: BotAskOutcome): FormattedText {
  switch (outcome.status) {
    case "answered":
      return formatMarkdown(truncate(outcome.answer, MAX_ANSWER_LENGTH));
    case "failed":
      return ASK_FAILED_REPLY;
    case "unconfigured":
      return ASK_UNCONFIGURED_REPLY;
  }
}

function auditParams(
  { kind, inReplyTo, question }: AskAction | FollowUpAction,
  outcome: BotAskOutcome,
): Record<string, string> {
  const queries = "queries" in outcome ? outcome.queries : [];
  return {
    eventId: inReplyTo,
    question: truncate(question, MAX_QUESTION_LENGTH),
    ...(kind === "follow-up" ? { followUp: "true" } : {}),
    queries: truncate(queries.join("\n\n"), MAX_PARAM_LENGTH),
    ...(outcome.status === "failed"
      ? { error: truncate(outcome.error, MAX_PARAM_LENGTH) }
      : {}),
  };
}

// Une question sur la base : le modèle interroge la base en lecture seule,
// sa réponse part dans le fil visé, ou hors fil s'il n'y en a pas, puis le
// journal garde la question et le SQL.
async function answer(
  action: AskAction | FollowUpAction,
  history: readonly ConversationTurn[],
  deps: BotDeps,
): Promise<void> {
  const { roomId, inReplyTo: eventId } = action;
  const outcome = await deps.ask(
    action.question,
    history,
    await senderFirstName(action.sender, deps),
  );
  if (outcome.status === "failed") {
    deps.log({ event: "bot.ask-failed", error: outcome.error });
  }
  const reply = replyOf(outcome);
  // `m.mentions` vide : un modérateur cité dans la réponse n'est pas notifié.
  const sent = await sendReply(
    roomId,
    {
      ...conversationReply(reply.body, action.threadRootId, eventId),
      ...reply,
      "m.mentions": {},
    },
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

// La racine et les dernières réponses du fil, ou `undefined` si le serveur
// ne les rend pas.
async function readThread(
  roomId: string,
  threadRootId: string,
  deps: BotDeps,
): Promise<FetchedEvent[] | undefined> {
  try {
    const [root, replies] = await Promise.all([
      deps.fetchEvent(roomId, threadRootId),
      deps.fetchThread(roomId, threadRootId),
    ]);
    return [root, ...replies];
  } catch (error) {
    deps.log({ event: "bot.lookup-failed", error: errorMessage(error) });
    return undefined;
  }
}

// Les derniers messages de la conversation hors fil, ou `undefined` si le
// serveur ne les rend pas.
async function readConversation(
  roomId: string,
  deps: BotDeps,
): Promise<FetchedEvent[] | undefined> {
  try {
    return outsideThreads(await deps.fetchRecent(roomId));
  } catch (error) {
    deps.log({ event: "bot.lookup-failed", error: errorMessage(error) });
    return undefined;
  }
}

// L'échange qui précède la question : le fil où elle est posée, ou la
// conversation pour une question hors fil. Rien pour un fil qu'elle ouvre.
async function readHistory(
  { roomId, threadRootId, inReplyTo }: AskAction,
  deps: BotDeps,
): Promise<FetchedEvent[] | undefined> {
  if (threadRootId === undefined) return readConversation(roomId, deps);
  if (threadRootId === inReplyTo) return undefined;
  return readThread(roomId, threadRootId, deps);
}

// Une question posée en mentionnant l'assistant, ou par un admin dans sa
// conversation privée. Le modèle reçoit l'échange qui la précède ; sans
// échange, ou s'il ne se relit pas, la question seule.
export async function handleAsk(
  action: AskAction,
  botUserId: string,
  deps: BotDeps,
): Promise<void> {
  const events = await readHistory(action, deps);
  const history =
    events === undefined
      ? undefined
      : questionHistory(events, botUserId, action.inReplyTo);
  await answer(action, history ?? [], deps);
}

// Un message sans mention dans un fil : l'assistant répond dès qu'il a déjà
// écrit dans ce fil. Dans un fil entre modérateurs seuls, il se tait.
export async function handleFollowUp(
  action: FollowUpAction,
  botUserId: string,
  deps: BotDeps,
): Promise<void> {
  const thread = await readThread(action.roomId, action.threadRootId, deps);
  if (thread === undefined) return;
  const history = questionHistory(thread, botUserId, action.inReplyTo);
  if (history === undefined) return;
  await acknowledged(action.roomId, action.inReplyTo, botUserId, deps, () =>
    answer(action, history, deps),
  );
}
