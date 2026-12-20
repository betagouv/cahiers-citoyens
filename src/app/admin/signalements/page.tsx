import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { getDatabase } from "@/db/client";
import {
  listHref,
  pageCount,
  parseListPage,
  sliceOf,
} from "@/lib/admin/admin-query";
import {
  REPORT_VIEWS,
  type ReportView,
  parseReportView,
  readReportCounts,
  readReports,
} from "@/lib/admin/dashboard";
import { formatNumber } from "@/lib/format";
import { AdminHero } from "../_components/admin-hero";
import { AdminPagination } from "../_components/admin-pagination";
import { LinkSegments } from "../_components/link-segments";
import { ReportsPanel } from "../_components/reports-panel";
import { toReportItem } from "../report-items";

export const metadata: Metadata = {
  title: "Signalements - Administration",
  robots: { index: false, follow: false },
};

const PAGE_SIZE = 20;
const PATH = "/admin/signalements";

const VIEWS: Record<ReportView, string> = {
  open: "À traiter",
  handled: "Historique",
};

function viewHref(view: ReportView, page: number): string {
  return listHref(PATH, page, view === "open" ? {} : { vue: view });
}

async function Reports({
  searchParams,
}: Pick<PageProps<"/admin/signalements">, "searchParams">) {
  await connection();
  const params = await searchParams;
  const view = parseReportView(params.vue);
  const page = parseListPage(params);
  const db = getDatabase();
  const [counts, reports] = await Promise.all([
    readReportCounts(db),
    readReports(db, view, sliceOf(page, PAGE_SIZE)),
  ]);
  const pages = pageCount(counts[view], PAGE_SIZE);
  return (
    <>
      <div className="fr-mb-3w flex flex-wrap items-center justify-between gap-2">
        <h2 className="fr-mb-0">
          {VIEWS[view]}
          {pages > 1 && `, page ${page} sur ${pages}`}
        </h2>
        <LinkSegments
          legend="Signalements à afficher"
          segments={REPORT_VIEWS.map((key) => ({
            label: `${VIEWS[key]} · ${formatNumber(counts[key])}`,
            href: viewHref(key, 1),
            active: key === view,
          }))}
        />
      </div>
      <ReportsPanel items={reports.map(toReportItem)} />
      <AdminPagination
        count={pages}
        current={page}
        href={(target) => viewHref(view, target)}
      />
    </>
  );
}

// Les signalements des visiteurs : les trancher, ou revenir sur une décision.
export default function Page({
  searchParams,
}: PageProps<"/admin/signalements">) {
  return (
    <>
      <AdminHero
        title="Signalements"
        lead="Masquer une page signalée ou la laisser en ligne, et revenir sur une décision."
        current={PATH}
      />
      <section className="fr-py-6w bg-[var(--background-alt-grey)]">
        <div className="fr-container">
          <Suspense fallback={<p>Chargement…</p>}>
            <Reports searchParams={searchParams} />
          </Suspense>
        </div>
      </section>
    </>
  );
}
