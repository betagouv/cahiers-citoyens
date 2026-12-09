import type { ReportTarget } from "../lib/page-report/page-report";
import { REPORT_KEY } from "../lib/tchap";
import type { FetchedEvent } from "../lib/tchap-account";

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

// La page signalée par le message en tête d'un fil. Seul un message de
// l'assistant compte : le formulaire public poste avec son compte, un membre
// du salon ne peut pas imiter un signalement.
export function parseReportRoot(
  event: FetchedEvent,
  botUserId: string,
): ReportTarget | undefined {
  if (event.sender !== botUserId) return undefined;
  const report = event.content[REPORT_KEY];
  if (!isRecord(report)) return legacyTarget(event.content.body);
  return target(report.notebook_id, report.page);
}
