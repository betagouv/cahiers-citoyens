import { type ReportTarget, isReportId } from "../lib/page-report/page-report";
import { REPORT_KEY } from "../lib/tchap";
import type { FetchedEvent } from "../lib/tchap-account";

// Un message de l'assistant qui porte une page : un signalement, un avis
// d'ingestion, ou une réponse de l'assistant dans le fil d'un signalement.
export interface ReportMessage {
  eventId: string;
  // Le fil du signalement : le message lui-même s'il n'est dans aucun fil.
  threadRootId: string;
  target: ReportTarget;
  // Le signalement en base, pour un signalement du formulaire et les
  // réponses de l'assistant dans son fil.
  reportId?: string;
}

// Signalements envoyés avant la clé structurée : la page se lit dans le texte.
const LEGACY_PREFIX = "Signalement";
const LEGACY_LINE = /^Cahier (\S+), page (\d{1,6})$/m;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function target(notebookId: unknown, page: unknown): ReportTarget | undefined {
  if (typeof notebookId !== "string" || notebookId === "") return undefined;
  if (typeof page !== "number" || !Number.isSafeInteger(page) || page < 1) {
    return undefined;
  }
  return { notebookId, page };
}

function legacyTarget(body: unknown): ReportTarget | undefined {
  if (typeof body !== "string" || !body.startsWith(LEGACY_PREFIX)) {
    return undefined;
  }
  const match = LEGACY_LINE.exec(body);
  return match ? target(match[1], Number(match[2])) : undefined;
}

function threadRootOf(event: FetchedEvent): string {
  const relation = event.content["m.relates_to"];
  return isRecord(relation) &&
    relation.rel_type === "m.thread" &&
    typeof relation.event_id === "string"
    ? relation.event_id
    : event.eventId;
}

function reportMessage(
  event: FetchedEvent,
  found: ReportTarget | undefined,
  reportId?: string,
): ReportMessage | undefined {
  if (found === undefined) return undefined;
  const message = {
    eventId: event.eventId,
    threadRootId: threadRootOf(event),
    target: found,
  };
  return reportId === undefined ? message : { ...message, reportId };
}

// Seul un message de l'assistant compte : le formulaire public et
// l'ingestion postent avec son compte, un membre du salon ne peut pas en
// imiter un pour faire masquer une page.
export function parseReportMessage(
  event: FetchedEvent,
  botUserId: string,
): ReportMessage | undefined {
  if (event.sender !== botUserId) return undefined;
  const report = event.content[REPORT_KEY];
  if (!isRecord(report)) return undefined;
  return reportMessage(
    event,
    target(report.notebook_id, report.page),
    isReportId(report.report_id) ? report.report_id : undefined,
  );
}

// La racine d'un fil où un modérateur mentionne l'assistant : un signalement
// d'avant la clé structurée compte aussi.
export function parseReportRoot(
  event: FetchedEvent,
  botUserId: string,
): ReportMessage | undefined {
  if (event.sender !== botUserId) return undefined;
  if (isRecord(event.content[REPORT_KEY])) {
    return parseReportMessage(event, botUserId);
  }
  return reportMessage(event, legacyTarget(event.content.body));
}
