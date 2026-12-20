import { eq } from "drizzle-orm";
import type { Database } from "../../db/client";
import { reports } from "../../db/schema";
import {
  type HidePageResult,
  type ShowPageResult,
  hidePage,
  showPage,
} from "../../ingestion/page-visibility";
import {
  type HandledReportStatus,
  isReportId,
} from "../page-report/page-report";
import { setReportStatus } from "../page-report/report-store";

// Les mêmes décisions que les boutons de l'assistant Tchap.
export const MODERATION_ACTIONS = ["hide", "keep", "show"] as const;

export type ModerationAction = (typeof MODERATION_ACTIONS)[number];

export interface Moderation {
  reportId: string;
  action: ModerationAction;
}

// Une décision, et qui la prend : l'adresse du compte admin, ou `page-admin`.
export interface ModerationRequest extends Moderation {
  handledBy: string;
}

// Inscrit dans `reports.handled_by` à la place d'un identifiant Matrix quand
// la page est ouverte sans connexion.
export const ADMIN_HANDLER = "page-admin";

export type PageResult = HidePageResult | ShowPageResult | "kept";

// La page visée accompagne le résultat, pour l'annoncer ; le message du
// signalement dans le salon Tchap, pour y reporter la décision.
export type ModerationOutcome =
  | { result: "report-not-found" }
  | {
      result: PageResult;
      notebookId: string;
      page: number;
      matrixEventId: string | null;
    };

function isModerationAction(value: unknown): value is ModerationAction {
  return MODERATION_ACTIONS.some((action) => action === value);
}

export function parseModeration(formData: FormData): Moderation | undefined {
  const reportId = formData.get("reportId");
  const action = formData.get("action");
  if (!isReportId(reportId) || !isModerationAction(action)) return undefined;
  return { reportId, action };
}

// Aucune décision quand la page n'existe plus : le signalement reste ouvert.
export const DECISIONS: Record<PageResult, HandledReportStatus | undefined> = {
  hidden: "hidden",
  "already-hidden": "hidden",
  shown: "kept",
  "already-visible": "kept",
  kept: "kept",
  "not-found": undefined,
};

async function applyAction(
  db: Database,
  { notebookId, page }: { notebookId: string; page: number },
  action: ModerationAction,
  now: Date,
): Promise<PageResult> {
  switch (action) {
    case "hide":
      return hidePage(db, notebookId, page, now);
    case "show":
      return showPage(db, notebookId, page);
    case "keep":
      return "kept";
  }
}

// Masque ou remet en ligne la page signalée, puis inscrit la décision sur le
// signalement, comme un clic dans le salon Tchap.
export async function moderateReport(
  db: Database,
  { reportId, action, handledBy }: ModerationRequest,
  now: Date,
): Promise<ModerationOutcome> {
  const [target] = await db
    .select({
      notebookId: reports.notebookId,
      page: reports.page,
      matrixEventId: reports.matrixEventId,
    })
    .from(reports)
    .where(eq(reports.id, reportId));
  if (target === undefined) return { result: "report-not-found" };
  const result = await applyAction(db, target, action, now);
  const status = DECISIONS[result];
  if (status !== undefined) {
    await setReportStatus(db, { reportId, status, handledBy }, now);
  }
  return { result, ...target };
}
