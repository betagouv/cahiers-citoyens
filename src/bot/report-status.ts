import type { HandledReportStatus } from "../lib/page-report/page-report";
import type { BotDeps, ReportStatusResult } from "./bot-deps";
import type { ActionResult } from "../lib/page-report/action-reply";
import { reportEdit, statusLine } from "../lib/page-report/report-edit";
import type { PageRequest } from "./page-action";
import { errorMessage } from "./respond";

// La décision que vaut le résultat d'une action. Aucune quand la page n'a
// pas pu être modifiée : le signalement reste ouvert.
const DECISIONS: Record<ActionResult, HandledReportStatus | undefined> = {
  hidden: "hidden",
  "already-hidden": "hidden",
  shown: "kept",
  "already-visible": "kept",
  kept: "kept",
  "not-found": undefined,
  failed: undefined,
};

async function displayName(userId: string, deps: BotDeps): Promise<string> {
  try {
    return await deps.displayName(userId);
  } catch (error) {
    deps.log({ event: "bot.lookup-failed", error: errorMessage(error) });
    return userId;
  }
}

// Le statut est en base : un échec ici ne le défait pas, et n'est pas
// réessayé.
async function editReport(
  { roomId, report, moderator, txnIds }: PageRequest,
  status: HandledReportStatus,
  handledAt: Date,
  deps: BotDeps,
): Promise<void> {
  try {
    const original = await deps.fetchEvent(roomId, report.threadRootId);
    const line = statusLine(
      status,
      await displayName(moderator, deps),
      handledAt,
    );
    const edit = reportEdit(original, report, line);
    if (edit !== undefined) await deps.send(roomId, edit, txnIds.edit);
  } catch (error) {
    deps.log({ event: "bot.edit-failed", error: errorMessage(error) });
  }
}

async function setStatus(
  reportId: string,
  status: HandledReportStatus,
  handledBy: string,
  deps: BotDeps,
): Promise<ReportStatusResult | { result: "failed" }> {
  try {
    return await deps.setReportStatus({ reportId, status, handledBy });
  } catch (error) {
    deps.log({ event: "bot.report-status-failed", error: errorMessage(error) });
    return { result: "failed" };
  }
}

// Inscrit la décision sur le signalement en base, puis l'affiche en tête de
// son message dans le salon. Un signalement sans identifiant (avis
// d'ingestion, signalement plus ancien) n'a pas de statut.
export async function markReport(
  request: PageRequest,
  result: ActionResult,
  deps: BotDeps,
): Promise<void> {
  const { reportId } = request.report;
  const status = DECISIONS[result];
  if (reportId === undefined || status === undefined) return;
  const outcome = await setStatus(reportId, status, request.moderator, deps);
  await deps.recordAudit({
    matrixUser: request.moderator,
    room: request.roomId,
    tool: "report_status",
    params: { reportId, status },
    outcome: outcome.result,
    confirmedBy: request.moderator,
  });
  if (outcome.result === "updated") {
    await editReport(request, status, outcome.handledAt, deps);
  }
}
