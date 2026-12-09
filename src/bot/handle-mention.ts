import type { BotDeps } from "./bot-deps";
import type { BotAction } from "./decide";
import { handleAsk } from "./handle-ask";
import { applyPageAction, threadReply } from "./page-action";
import { type ReportMessage, parseReportRoot } from "./report-root";
import { bestEffort, errorMessage, sendReply, showTyping } from "./respond";

type MentionAction = Extract<BotAction, { kind: "reply" | "command" | "ask" }>;
type CommandAction = Extract<BotAction, { kind: "command" }>;

export const NOT_A_REPORT_REPLY =
  "Je ne trouve pas de signalement en tête de ce fil.";

export const LOOKUP_FAILED_REPLY =
  "Je n’arrive pas à relire le signalement en tête de ce fil. Réessayez dans un moment.";

// Une réponse en texte seul, inscrite au journal comme mention.
async function replyText(
  action: MentionAction,
  text: string,
  outcome: string,
  params: Record<string, string>,
  deps: BotDeps,
): Promise<void> {
  const { roomId, inReplyTo: eventId } = action;
  const sent = await sendReply(
    roomId,
    threadReply(text, action.threadRootId, eventId),
    `reply-${eventId}`,
    deps,
  );
  await deps.recordAudit({
    matrixUser: action.sender,
    room: roomId,
    tool: "mention",
    params: {
      eventId,
      ...params,
      ...(sent.status === "failed" ? { error: sent.error } : {}),
    },
    outcome: sent.status === "failed" ? "failed" : outcome,
  });
}

type RootLookup =
  | { status: "found"; report: ReportMessage }
  | { status: "not-a-report" }
  | { status: "failed"; error: string };

async function readRoot(
  { roomId, threadRootId }: CommandAction,
  botUserId: string,
  deps: BotDeps,
): Promise<RootLookup> {
  try {
    const report = parseReportRoot(
      await deps.fetchEvent(roomId, threadRootId),
      botUserId,
    );
    return report === undefined
      ? { status: "not-a-report" }
      : { status: "found", report };
  } catch (error) {
    const message = errorMessage(error);
    deps.log({ event: "bot.lookup-failed", error: message });
    return { status: "failed", error: message };
  }
}

// Pour un signalement sans bouton : la commande fait ce que ferait le clic.
async function runCommand(
  action: CommandAction,
  botUserId: string,
  deps: BotDeps,
): Promise<void> {
  const root = await readRoot(action, botUserId, deps);
  switch (root.status) {
    case "failed":
      return replyText(
        action,
        LOOKUP_FAILED_REPLY,
        "failed",
        { error: root.error },
        deps,
      );
    case "not-a-report":
      return replyText(action, NOT_A_REPORT_REPLY, "not-a-report", {}, deps);
    case "found":
      return applyPageAction(
        {
          roomId: action.roomId,
          kind: action.command,
          report: root.report,
          inReplyTo: action.inReplyTo,
          moderator: action.sender,
          txnIds: {
            reply: `reply-${action.inReplyTo}`,
            button: `reply-react-${action.inReplyTo}`,
          },
        },
        deps,
      );
  }
}

// Une mention : 👀 sur le message, l'indicateur d'écriture le temps de
// préparer la réponse, la réponse dans le fil, puis le journal.
export async function handleMention(
  action: MentionAction,
  botUserId: string,
  deps: BotDeps,
): Promise<void> {
  const { roomId, inReplyTo: eventId } = action;
  // Même identifiant à chaque passage : un lot rejoué ne double pas la réaction.
  await bestEffort(
    () => deps.react(roomId, eventId, "👀", `react-${eventId}`),
    "bot.react-failed",
    deps,
  );
  await showTyping(roomId, botUserId, true, deps);
  switch (action.kind) {
    case "reply":
      await replyText(action, action.text, "replied", {}, deps);
      break;
    case "command":
      await runCommand(action, botUserId, deps);
      break;
    case "ask":
      await handleAsk(action, deps);
      break;
  }
  await showTyping(roomId, botUserId, false, deps);
}
