import {
  type ActionResult,
  resultText,
  threadReply,
  undoButton,
} from "../lib/page-report/action-reply";
import { PAGE_BUTTONS, type PageActionKind, REPORT_KEY } from "../lib/tchap";
import type { BotDeps } from "./bot-deps";
import type { ReportMessage } from "../lib/page-report/report-edit";
import { markReport } from "./report-status";
import { bestEffort, errorMessage, sendReply } from "./respond";

// Une action demandée par un modérateur, d'un clic ou d'une mention, sur la
// page que porte un message de l'assistant.
export interface PageRequest {
  roomId: string;
  kind: PageActionKind;
  report: ReportMessage;
  // Le message auquel la réponse répond : le bouton cliqué ou la mention.
  inReplyTo: string;
  moderator: string;
  // Tirés de l'événement déclencheur : un lot rejoué ne double ni la réponse,
  // ni son bouton, ni la modification du signalement.
  txnIds: { reply: string; button: string; edit: string };
}

const TOOLS: Record<PageActionKind, string> = {
  hide: "hide_page",
  show: "show_page",
  keep: "keep_page",
};

async function run(
  { kind, report: { target } }: PageRequest,
  deps: BotDeps,
): Promise<ActionResult> {
  try {
    switch (kind) {
      case "hide":
        return await deps.hidePage(target.notebookId, target.page);
      case "show":
        return await deps.showPage(target.notebookId, target.page);
      case "keep":
        return "kept";
    }
  } catch (error) {
    deps.log({ event: "bot.action-failed", error: errorMessage(error) });
    return "failed";
  }
}

// Applique l'action sans attendre de confirmation : le bouton posé sous la
// réponse l'annule d'un clic. La réponse porte la page, pour que ce bouton
// la retrouve. Rejouée, l'action ne change rien de plus : masquer une page
// masquée ne fait rien.
export async function applyPageAction(
  request: PageRequest,
  deps: BotDeps,
): Promise<void> {
  const { roomId, report, txnIds, moderator } = request;
  const { notebookId, page } = report.target;
  const result = await run(request, deps);
  const sent = await sendReply(
    roomId,
    {
      ...threadReply(
        resultText(report.target, result),
        report.threadRootId,
        request.inReplyTo,
      ),
      [REPORT_KEY]: {
        notebook_id: notebookId,
        page,
        ...(report.reportId === undefined
          ? {}
          : { report_id: report.reportId }),
      },
    },
    txnIds.reply,
    deps,
  );
  const button = undoButton(result);
  if (sent.status === "sent" && button !== undefined) {
    const label = PAGE_BUTTONS[button];
    await bestEffort(
      () => deps.react(roomId, sent.eventId, label, txnIds.button),
      "bot.react-failed",
      deps,
    );
  }
  await deps.recordAudit({
    matrixUser: moderator,
    room: roomId,
    tool: TOOLS[request.kind],
    params: {
      notebookId,
      page: String(page),
      targetEventId: report.eventId,
      ...(sent.status === "failed" ? { replyError: sent.error } : {}),
    },
    outcome: result,
    confirmedBy: moderator,
  });
  await markReport(request, result, deps);
}
