import type { AuditRow } from "./audit-store";
import type { CryptoState } from "./crypto-state-store";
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
  cryptoState: "/api/bot/crypto-state",
  epoch: "/api/bot/epoch",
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

// L'instantané d'un appareil neuf pèse une vingtaine de Ko ; il grossit avec
// les clés de salon reçues.
const MAX_STORE_LENGTH = 8 * 1024 * 1024;

function isBase64(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= MAX_STORE_LENGTH &&
    value.length % 4 === 0 &&
    /^[A-Za-z0-9+/]+={0,2}$/.test(value)
  );
}

// Une génération de worker, rendue par `/api/bot/epoch`.
export function isEpoch(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

// `{epoch, token, deviceId, store}` : la génération du worker qui écrit, le
// jeton de synchronisation Matrix d'un lot et l'appareil de chiffrement après
// ce lot, son stockage en base64.
export function parseCryptoState(body: unknown): CryptoState | undefined {
  if (!isRecord(body)) return undefined;
  const { epoch, token, deviceId, store } = body;
  if (
    !isEpoch(epoch) ||
    !isText(token) ||
    !isText(deviceId) ||
    !isBase64(store)
  ) {
    return undefined;
  }
  return { epoch, token, device: { deviceId, store } };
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
