import type { BotDeps } from "./bot-deps";
import type { BotAction } from "./decide";
import { applyPageAction } from "./page-action";
import type { ReportMessage } from "../lib/page-report/report-edit";
import { parseReportMessage } from "./report-root";
import { errorMessage, showTyping } from "./respond";

type ButtonAction = Extract<BotAction, { kind: "button" }>;

// Le même texte posé sur un autre message est ignoré sans réponse : seul un
// message de l'assistant qui porte une page en fait un bouton.
async function readTarget(
  { roomId, targetEventId }: ButtonAction,
  botUserId: string,
  deps: BotDeps,
): Promise<ReportMessage | undefined> {
  try {
    return parseReportMessage(
      await deps.fetchEvent(roomId, targetEventId),
      botUserId,
    );
  } catch (error) {
    deps.log({ event: "bot.lookup-failed", error: errorMessage(error) });
    return undefined;
  }
}

// Un modérateur a cliqué sur « Masquer la page », « Remettre en ligne » ou
// « Laisser en ligne ».
export async function handleButton(
  action: ButtonAction,
  botUserId: string,
  deps: BotDeps,
): Promise<void> {
  const report = await readTarget(action, botUserId, deps);
  if (report === undefined) return;
  const { roomId, reactionEventId } = action;
  await showTyping(roomId, botUserId, true, deps);
  await applyPageAction(
    {
      roomId,
      kind: action.button,
      report,
      inReplyTo: report.eventId,
      moderator: action.moderator,
      txnIds: {
        reply: `button-${reactionEventId}`,
        button: `button-react-${reactionEventId}`,
        edit: `button-edit-${reactionEventId}`,
      },
    },
    deps,
  );
  await showTyping(roomId, botUserId, false, deps);
}
