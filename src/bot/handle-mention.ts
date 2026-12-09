import type { ReportTarget } from "../lib/page-report/page-report";
import type { TchapMessageContent } from "../lib/tchap";
import type { BotDeps } from "./bot-deps";
import type { BotAction } from "./decide";
import { previewContent, threadReply } from "./page-action";
import { parseReportRoot } from "./report-root";
import { bestEffort, errorMessage, sendReply, showTyping } from "./respond";

type MentionAction = Extract<BotAction, { kind: "reply" | "preview" }>;

interface Answer {
  content: TchapMessageContent;
  outcome: string;
  params: Record<string, string>;
}

export const NOT_A_REPORT_REPLY =
  "Je ne trouve pas de signalement en tête de ce fil.";

export const LOOKUP_FAILED_REPLY =
  "Je n’arrive pas à relire le signalement en tête de ce fil. Réessayez dans un moment.";

async function previewAnswer(
  action: Extract<MentionAction, { kind: "preview" }>,
  botUserId: string,
  deps: BotDeps,
): Promise<Answer> {
  const { roomId, threadRootId, inReplyTo } = action;
  function reply(text: string, outcome: string, params = {}): Answer {
    return {
      content: threadReply(text, threadRootId, inReplyTo),
      outcome,
      params,
    };
  }
  let target: ReportTarget | undefined;
  try {
    target = parseReportRoot(
      await deps.fetchEvent(roomId, threadRootId),
      botUserId,
    );
  } catch (error) {
    const message = errorMessage(error);
    deps.log({ event: "bot.lookup-failed", error: message });
    return reply(LOOKUP_FAILED_REPLY, "failed", { error: message });
  }
  if (target === undefined) return reply(NOT_A_REPORT_REPLY, "not-a-report");
  const pageAction = {
    ...target,
    kind: action.command,
    requestedBy: action.sender,
  };
  return {
    content: previewContent(pageAction, threadRootId, inReplyTo),
    outcome: "previewed",
    params: {
      command: action.command,
      notebookId: target.notebookId,
      page: String(target.page),
    },
  };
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
  const answer =
    action.kind === "reply"
      ? {
          content: threadReply(action.text, action.threadRootId, eventId),
          outcome: "replied",
          params: {},
        }
      : await previewAnswer(action, botUserId, deps);
  const error = await sendReply(
    roomId,
    answer.content,
    `reply-${eventId}`,
    deps,
  );
  await showTyping(roomId, botUserId, false, deps);
  await deps.recordAudit({
    matrixUser: action.sender,
    room: roomId,
    tool: "mention",
    params: {
      eventId,
      ...answer.params,
      ...(error === undefined ? {} : { error }),
    },
    outcome: error === undefined ? answer.outcome : "failed",
  });
}
