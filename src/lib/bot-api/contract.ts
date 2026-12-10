import type { AuditRow } from "../../bot/bot-audit";
import {
  type HandledReportStatus,
  type ReportTarget,
  isReportId,
} from "../page-report/page-report";
import type { ReportStatusChange } from "../page-report/report-store";

// Les écritures de l'assistant Tchap passent par ces routes du site :
// l'assistant ne lit la base qu'avec un utilisateur en lecture seule.
export const BOT_API_PATHS = {
  hidePage: "/api/bot/pages/hide",
  showPage: "/api/bot/pages/show",
  audit: "/api/bot/audit",
  syncToken: "/api/bot/sync-token",
  reportStatus: "/api/bot/reports/status",
  deliveries: "/api/bot/deliveries",
  deliveryNotify: "/api/bot/deliveries/notify",
} as const;

// Statuts qu'un modérateur peut donner à un signalement.
export const HANDLED_REPORT_STATUSES = [
  "hidden",
  "kept",
] as const satisfies readonly HandledReportStatus[];

// Au-delà, ce n'est plus un identifiant Matrix, un outil ni un résultat.
const MAX_TEXT_LENGTH = 1000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isText(value: unknown): value is string {
  return (
    typeof value === "string" && value !== "" && value.length <= MAX_TEXT_LENGTH
  );
}

function parseParams(value: unknown): Record<string, string> | undefined {
  if (!isRecord(value)) return undefined;
  const params: Record<string, string> = {};
  for (const [key, param] of Object.entries(value)) {
    if (typeof param !== "string" || param.length > MAX_TEXT_LENGTH) {
      return undefined;
    }
    params[key] = param;
  }
  return params;
}

// `{notebookId, page}` : la page à masquer ou à remettre en ligne.
export function parsePageTarget(body: unknown): ReportTarget | undefined {
  if (!isRecord(body)) return undefined;
  const { notebookId, page } = body;
  if (!isText(notebookId)) return undefined;
  if (typeof page !== "number" || !Number.isSafeInteger(page) || page < 1) {
    return undefined;
  }
  return { notebookId, page };
}

export function parseAuditRow(body: unknown): AuditRow | undefined {
  if (!isRecord(body)) return undefined;
  const { matrixUser, room, tool, outcome, confirmedBy } = body;
  const params = parseParams(body.params);
  if (
    !isText(matrixUser) ||
    !isText(room) ||
    !isText(tool) ||
    !isText(outcome) ||
    params === undefined
  ) {
    return undefined;
  }
  const row: AuditRow = { matrixUser, room, tool, params, outcome };
  if (confirmedBy === undefined) return row;
  return isText(confirmedBy) ? { ...row, confirmedBy } : undefined;
}

// `{value}` : le jeton de synchronisation Matrix à garder.
export function parseSyncToken(body: unknown): string | undefined {
  return isRecord(body) && isText(body.value) ? body.value : undefined;
}

// `{reportId, status, handledBy}` : la décision d'un modérateur sur un
// signalement.
export function parseReportStatusChange(
  body: unknown,
): ReportStatusChange | undefined {
  if (!isRecord(body)) return undefined;
  const { reportId, status, handledBy } = body;
  const handled = HANDLED_REPORT_STATUSES.find(
    (candidate) => candidate === status,
  );
  if (!isReportId(reportId) || handled === undefined || !isText(handledBy)) {
    return undefined;
  }
  return { reportId, status: handled, handledBy };
}
