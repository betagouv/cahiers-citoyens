import {
  and,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  ne,
  sql,
} from "drizzle-orm";
import type { Database } from "../../db/client";
import {
  deliveries,
  notebookVersions,
  notebooks,
  pages,
  reports,
} from "../../db/schema";
import type { DeliveryStatus } from "../../ingestion/delivery-status";
import type { IngestError } from "../../ingestion/errors";
import type { ReportReason, ReportStatus } from "../page-report/page-report";

export interface Overview {
  publishedNotebooks: number;
  withdrawnNotebooks: number;
  visiblePages: number;
  hiddenPages: number;
  openReports: number;
  handledReports: number;
  deliveries: number;
  // Refusés ou en échec : le déposant a des erreurs à corriger, ou l'équipe.
  troubledDeliveries: number;
}

function countWhere(condition: ReturnType<typeof eq>) {
  return sql<number>`count(*) filter (where ${condition})`.mapWith(Number);
}

export async function readOverview(db: Database): Promise<Overview> {
  const [[notebookCounts], [pageCounts], [reportCounts], [deliveryCounts]] =
    await Promise.all([
      db
        .select({
          published: countWhere(eq(notebooks.status, "published")),
          withdrawn: countWhere(eq(notebooks.status, "withdrawn")),
        })
        .from(notebooks),
      db
        .select({
          visible: countWhere(isNull(pages.hiddenAt)),
          hidden: countWhere(isNotNull(pages.hiddenAt)),
        })
        .from(pages)
        .innerJoin(notebooks, eq(notebooks.id, pages.notebookId))
        .where(eq(notebooks.status, "published")),
      db
        .select({
          open: countWhere(eq(reports.status, "open")),
          handled: countWhere(ne(reports.status, "open")),
        })
        .from(reports),
      db
        .select({
          all: sql<number>`count(*)`.mapWith(Number),
          troubled: countWhere(
            inArray(deliveries.status, ["rejected", "failed"]),
          ),
        })
        .from(deliveries),
    ]);
  return {
    publishedNotebooks: notebookCounts.published,
    withdrawnNotebooks: notebookCounts.withdrawn,
    visiblePages: pageCounts.visible,
    hiddenPages: pageCounts.hidden,
    openReports: reportCounts.open,
    handledReports: reportCounts.handled,
    deliveries: deliveryCounts.all,
    troubledDeliveries: deliveryCounts.troubled,
  };
}

// Versions publiées un jour donné (heure de Paris) : `created` pour les
// cahiers nouveaux, `replaced` pour une nouvelle version d'un cahier en ligne.
export interface DailyPublications {
  day: string;
  created: number;
  replaced: number;
}

const PARIS_DAY = sql<string>`to_char(${notebookVersions.createdAt} at time zone 'Europe/Paris', 'YYYY-MM-DD')`;

export async function readDailyPublications(
  db: Database,
  since: Date,
): Promise<DailyPublications[]> {
  return db
    .select({
      day: PARIS_DAY,
      created: countWhere(eq(notebookVersions.version, 1)),
      replaced: countWhere(ne(notebookVersions.version, 1)),
    })
    .from(notebookVersions)
    .where(gte(notebookVersions.createdAt, since))
    .groupBy(PARIS_DAY)
    .orderBy(PARIS_DAY);
}

export interface DeliveryRow {
  id: number;
  name: string;
  status: DeliveryStatus;
  receivedAt: Date;
  publishedCount: number;
  replacedCount: number;
  unchangedCount: number;
  errors: IngestError[];
}

// Une page de résultats : `offset` lignes sautées, `limit` lues au plus.
export interface Slice {
  limit: number;
  offset: number;
}

export async function readRecentDeliveries(
  db: Database,
  { limit, offset }: Slice,
): Promise<DeliveryRow[]> {
  return db
    .select({
      id: deliveries.id,
      name: deliveries.name,
      status: deliveries.status,
      receivedAt: deliveries.receivedAt,
      publishedCount: deliveries.publishedCount,
      replacedCount: deliveries.replacedCount,
      unchangedCount: deliveries.unchangedCount,
      errors: deliveries.errors,
    })
    .from(deliveries)
    .orderBy(desc(deliveries.receivedAt), desc(deliveries.id))
    .limit(limit)
    .offset(offset);
}

export const REPORT_VIEWS = ["open", "handled"] as const;

export type ReportView = (typeof REPORT_VIEWS)[number];

export function parseReportView(value: unknown): ReportView {
  return value === "handled" ? "handled" : "open";
}

// La page telle qu'elle est aujourd'hui : en ligne, masquée, ou absente
// (cahier retiré, page disparue d'une nouvelle version).
export type PageState = "visible" | "hidden" | "gone";

export interface ReportRow {
  id: string;
  notebookId: string;
  page: number;
  municipalityName: string | null;
  departmentCode: string | null;
  reason: ReportReason;
  comment: string;
  createdAt: Date;
  status: ReportStatus;
  handledBy: string | null;
  handledAt: Date | null;
  pageState: PageState;
}

const PAGE_STATE = sql<PageState>`case when ${pages.number} is null or ${notebooks.status} <> 'published' then 'gone' when ${pages.hiddenAt} is null then 'visible' else 'hidden' end`;

export async function readReports(
  db: Database,
  view: ReportView,
  { limit, offset }: Slice,
): Promise<ReportRow[]> {
  return db
    .select({
      id: reports.id,
      notebookId: reports.notebookId,
      page: reports.page,
      municipalityName: notebooks.municipalityName,
      departmentCode: notebooks.departmentCode,
      reason: reports.reason,
      comment: reports.comment,
      createdAt: reports.createdAt,
      status: reports.status,
      handledBy: reports.handledBy,
      handledAt: reports.handledAt,
      pageState: PAGE_STATE,
    })
    .from(reports)
    .innerJoin(notebooks, eq(notebooks.id, reports.notebookId))
    .leftJoin(
      pages,
      and(
        eq(pages.notebookId, reports.notebookId),
        eq(pages.number, reports.page),
      ),
    )
    .where(
      view === "open" ? eq(reports.status, "open") : ne(reports.status, "open"),
    )
    .orderBy(
      view === "open" ? desc(reports.createdAt) : desc(reports.handledAt),
      desc(reports.id),
    )
    .limit(limit)
    .offset(offset);
}
