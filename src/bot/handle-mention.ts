import type { BotDeps } from "./bot-deps";
import type { BotAction } from "./decide";
import { handleAsk } from "./handle-ask";
import type { FormattedText } from "./markdown-message";
import { mentionReply } from "./mention-replies";
import { conversationReply } from "../lib/page-report/action-reply";
import { applyPageAction } from "./page-action";
import type { ReportMessage } from "../lib/page-report/report-edit";
import { parseReportRoot } from "./report-root";
import { acknowledged, errorMessage, sendReply } from "./respond";
import { richMessage } from "./rich-message";
import { senderFirstName } from "./sender-name";

type MentionAction = Extract<BotAction, { kind: "reply" | "command" | "ask" }>;
type CommandAction = Extract<BotAction, { kind: "command" }>;
type ReplyAction = Extract<BotAction, { kind: "reply" }>;

export const NOT_A_REPORT_REPLY = richMessage([
  "Je ne trouve pas de signalement en tête de ce fil.",
]);

export const LOOKUP_FAILED_REPLY = richMessage(
  ["Je n’arrive pas à relire le signalement en tête de ce fil."],
  ["Réessayez dans un moment."],
);

// Une réponse fixe, inscrite au journal comme mention.
async function replyText(
  action: MentionAction,
  message: FormattedText,
  outcome: string,
  params: Record<string, string>,
  deps: BotDeps,
): Promise<void> {
  const { roomId, inReplyTo: eventId } = action;
  const sent = await sendReply(
    roomId,
    {
      ...conversationReply(message.body, action.threadRootId, eventId),
      ...message,
    },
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
            edit: `reply-edit-${action.inReplyTo}`,
          },
        },
        deps,
      );
  }
}

// Seule l'aide salue par le prénom : inutile de le chercher pour le reste.
async function replyFixed(action: ReplyAction, deps: BotDeps): Promise<void> {
  const firstName =
    action.reply === "help"
      ? await senderFirstName(action.sender, deps)
      : undefined;
  await replyText(
    action,
    mentionReply(action.reply, firstName, deps.answersAnalytics),
    "replied",
    {},
    deps,
  );
}

// Une mention : 👀 sur le message, l'indicateur d'écriture le temps de
// préparer la réponse, la réponse dans le fil, puis le journal.
export async function handleMention(
  action: MentionAction,
  botUserId: string,
  deps: BotDeps,
): Promise<void> {
  await acknowledged(action.roomId, action.inReplyTo, botUserId, deps, () => {
    switch (action.kind) {
      case "reply":
        return replyFixed(action, deps);
      case "command":
        return runCommand(action, botUserId, deps);
      case "ask":
        return handleAsk(action, botUserId, deps);
    }
  });
}
