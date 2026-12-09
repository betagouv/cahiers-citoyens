import type {
  HidePageResult,
  ShowPageResult,
} from "../ingestion/page-visibility";
import type { ReportTarget } from "../lib/page-report/page-report";
import {
  ACTION_KEY,
  PAGE_ACTION_KINDS,
  type PageActionKind,
  type TchapTextContent,
} from "../lib/tchap";
import type { FetchedEvent } from "../lib/tchap-account";

export interface PageAction extends ReportTarget {
  kind: PageActionKind;
  // Qui l'a demandée, pour le journal.
  requestedBy: string;
}

// Un aperçu posté par l'assistant : l'action qu'il porte attend un ✅.
export interface Preview {
  eventId: string;
  threadRootId: string;
  sentAt: Date;
  action: PageAction;
}

const VALIDITY_MS = 24 * 60 * 60 * 1000;

const CONFIRM_HINT =
  "Un modérateur confirme en réagissant ✅ à ce message (valable 24 h).";

export function previewText({ kind, notebookId, page }: PageAction): string {
  switch (kind) {
    case "hide":
      return `Masquer la page ${page} du cahier ${notebookId} ? Elle disparaîtra du site et de la recherche jusqu’à ce qu’on la démasque, ou qu’une version au texte corrigé arrive. ${CONFIRM_HINT}`;
    case "show":
      return `Remettre en ligne la page ${page} du cahier ${notebookId} ? Elle reviendra sur le site et dans la recherche. ${CONFIRM_HINT}`;
  }
}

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

export function previewContent(
  action: PageAction,
  threadRootId: string,
  inReplyTo: string,
): TchapTextContent {
  return {
    ...threadReply(previewText(action), threadRootId, inReplyTo),
    [ACTION_KEY]: {
      kind: action.kind,
      notebook_id: action.notebookId,
      page: action.page,
      requested_by: action.requestedBy,
    },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isKind(value: unknown): value is PageActionKind {
  return PAGE_ACTION_KINDS.some((kind) => kind === value);
}

function parseAction(value: unknown): PageAction | undefined {
  if (
    !isRecord(value) ||
    !isKind(value.kind) ||
    typeof value.notebook_id !== "string" ||
    typeof value.page !== "number" ||
    typeof value.requested_by !== "string"
  ) {
    return undefined;
  }
  return {
    kind: value.kind,
    notebookId: value.notebook_id,
    page: value.page,
    requestedBy: value.requested_by,
  };
}

function threadRootOf(event: FetchedEvent): string {
  const relation = event.content["m.relates_to"];
  return isRecord(relation) &&
    relation.rel_type === "m.thread" &&
    typeof relation.event_id === "string"
    ? relation.event_id
    : event.eventId;
}

// Seul un aperçu de l'assistant porte une action : un membre du salon ne
// peut pas en fabriquer un qu'un modérateur confirmerait par mégarde.
export function parsePreview(
  event: FetchedEvent,
  botUserId: string,
): Preview | undefined {
  if (event.sender !== botUserId) return undefined;
  const action = parseAction(event.content[ACTION_KEY]);
  if (action === undefined) return undefined;
  return {
    eventId: event.eventId,
    threadRootId: threadRootOf(event),
    sentAt: event.sentAt,
    action,
  };
}

export function isExpired({ sentAt }: Preview, now: Date): boolean {
  return now.getTime() - sentAt.getTime() > VALIDITY_MS;
}

export function resultText(
  { notebookId, page }: ReportTarget,
  result: HidePageResult | ShowPageResult,
): string {
  switch (result) {
    case "hidden":
      return `Page ${page} du cahier ${notebookId} masquée.`;
    case "already-hidden":
      return `La page ${page} du cahier ${notebookId} était déjà masquée.`;
    case "shown":
      return `Page ${page} du cahier ${notebookId} remise en ligne.`;
    case "already-visible":
      return `La page ${page} du cahier ${notebookId} était déjà en ligne.`;
    case "not-found":
      return "Cette page n’est plus en ligne.";
  }
}
