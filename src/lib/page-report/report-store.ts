import { and, eq, or, sql } from "drizzle-orm";
import type { Database } from "../../db/client";
import { reports } from "../../db/schema";
import type { HandledReportStatus, PageReport } from "./page-report";

// Renvoie l'identifiant du signalement, que porte ensuite son message Tchap.
export async function insertReport(
  db: Database,
  { notebookId, page, reason, comment }: PageReport,
): Promise<string> {
  const [row] = await db
    .insert(reports)
    .values({ notebookId, page, reason, comment })
    .returning({ id: reports.id });
  return row.id;
}

export async function setReportEventId(
  db: Database,
  reportId: string,
  matrixEventId: string,
): Promise<void> {
  await db
    .update(reports)
    .set({ matrixEventId })
    .where(eq(reports.id, reportId));
}

export interface ReportStatusChange {
  reportId: string;
  status: HandledReportStatus;
  // Identifiant Matrix du modérateur.
  handledBy: string;
}

// Une page masquée règle aussi les autres signalements encore ouverts sur
// elle ; laisser une page en ligne ne règle que le signalement tranché.
// Le dernier modérateur qui tranche l'emporte.
export async function setReportStatus(
  db: Database,
  { reportId, status, handledBy }: ReportStatusChange,
  now: Date,
): Promise<"updated" | "not-found"> {
  const clicked = eq(reports.id, reportId);
  const target =
    status === "hidden"
      ? or(
          clicked,
          and(
            eq(reports.status, "open"),
            sql`(${reports.notebookId}, ${reports.page}) = (select notebook_id, page from reports where id = ${reportId})`,
          ),
        )
      : clicked;
  const rows = await db
    .update(reports)
    .set({ status, handledBy, handledAt: now })
    .where(target)
    .returning({ id: reports.id });
  return rows.some(({ id }) => id === reportId) ? "updated" : "not-found";
}
