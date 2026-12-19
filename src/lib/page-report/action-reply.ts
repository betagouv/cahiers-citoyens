import type {
  HidePageResult,
  ShowPageResult,
} from "../../ingestion/page-visibility";
import {
  PAGE_BUTTONS,
  type PageActionKind,
  type TchapTextContent,
} from "../tchap";
import type { ReportTarget } from "./page-report";

// Les réponses de l'assistant à une action sur une page signalée, partagées
// avec la page admin du site qui annonce ses décisions dans le même salon.

// `kept` : « Laisser en ligne », la page ne change pas.
export type ActionResult = HidePageResult | ShowPageResult | "kept" | "failed";

export const ACTION_FAILED_REPLY =
  "La page n’a pas pu être modifiée. Réessayez dans un moment.";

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
