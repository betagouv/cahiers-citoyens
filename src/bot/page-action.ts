import type {
  HidePageResult,
  ShowPageResult,
} from "../ingestion/page-visibility";
import type { ReportTarget } from "../lib/page-report/page-report";
import {
  PAGE_BUTTONS,
  type PageActionKind,
  REPORT_KEY,
  type TchapTextContent,
} from "../lib/tchap";
import type { BotDeps } from "./bot-deps";
import type { ReportMessage } from "./report-root";
import { markReport } from "./report-status";
import { bestEffort, errorMessage, sendReply } from "./respond";

// `kept` : « Laisser en ligne », la page ne change pas.
export type ActionResult = HidePageResult | ShowPageResult | "kept" | "failed";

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

export const ACTION_FAILED_REPLY =
  "La page n’a pas pu être modifiée. Réessayez dans un moment.";

const TOOLS: Record<PageActionKind, string> = {
  hide: "hide_page",
  show: "show_page",
  keep: "keep_page",
};

export function threadReply(
  text: string,
  threadRootId: string,
  inReplyTo: string,
): TchapTextContent {
  return {
    msgtype: "m.text",
    body: text,
    "m.relates_to": {
      rel_type: "m.thread",
      event_id: threadRootId,
      is_falling_back: true,
      "m.in_reply_to": { event_id: inReplyTo },
    },
  };
}

// Sans fil, une réponse simple dans la conversation, sans citation.
export function conversationReply(
  text: string,
  threadRootId: string | undefined,
  inReplyTo: string,
): TchapTextContent {
  return threadRootId === undefined
    ? { msgtype: "m.text", body: text }
    : threadReply(text, threadRootId, inReplyTo);
}

export function resultText(
  { notebookId, page }: ReportTarget,
  result: ActionResult,
): string {
  switch (result) {
    case "hidden":
      return `Page ${page} du cahier ${notebookId} masquée. Pour l’annuler, cliquez sur « ${PAGE_BUTTONS.show} » sous ce message.`;
    case "already-hidden":
      return `La page ${page} du cahier ${notebookId} était déjà masquée. Pour la remettre en ligne, cliquez sur « ${PAGE_BUTTONS.show} » sous ce message.`;
    case "shown":
      return `Page ${page} du cahier ${notebookId} remise en ligne. Pour la masquer de nouveau, cliquez sur « ${PAGE_BUTTONS.hide} » sous ce message.`;
    case "already-visible":
      return `La page ${page} du cahier ${notebookId} était déjà en ligne. Pour la masquer, cliquez sur « ${PAGE_BUTTONS.hide} » sous ce message.`;
    case "kept":
      return "Signalement traité : page laissée en ligne.";
    case "not-found":
      return "Cette page n’est plus en ligne.";
    case "failed":
      return ACTION_FAILED_REPLY;
  }
}

// Le bouton qui défait le résultat, d'un clic. Aucun quand il n'y a rien à
// défaire.
export function undoButton(result: ActionResult): PageActionKind | undefined {
  switch (result) {
    case "hidden":
    case "already-hidden":
      return "show";
    case "shown":
    case "already-visible":
    case "kept":
      return "hide";
    case "not-found":
    case "failed":
      return undefined;
  }
}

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
