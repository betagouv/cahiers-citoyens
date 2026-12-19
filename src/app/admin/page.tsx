import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Button } from "@codegouvfr/react-dsfr/Button";
import { getDatabase } from "@/db/client";
import {
  type AdminQuery,
  adminHref,
  pageCount,
  parseAdminQuery,
  sliceOf,
} from "@/lib/admin/admin-query";
import {
  REPORT_VIEWS,
  type ReportView,
  readDailyPublications,
  readOverview,
  readRecentDeliveries,
  readReports,
} from "@/lib/admin/dashboard";
import { fillDays, sinceDays } from "@/lib/admin/publication-days";
import { AdminNav } from "./_components/admin-nav";
import { AdminPagination } from "./_components/admin-pagination";
import { DeliveriesTable } from "./_components/deliveries-table";
import { OverviewTiles } from "./_components/overview-tiles";
import { PublicationsChart } from "./_components/publications-chart";
import { ReportsPanel } from "./_components/reports-panel";
import { toReportItem } from "./report-items";

export const metadata: Metadata = {
  title: "Administration",
  robots: { index: false, follow: false },
};

const CHART_DAYS = 30;
const DELIVERY_PAGE_SIZE = 20;
const REPORT_PAGE_SIZE = 50;

const VIEWS: Record<ReportView, string> = {
  open: "À traiter",
  handled: "Historique",
};

function ViewLinks({ query }: { query: AdminQuery }) {
  return (
    <ul className="fr-btns-group fr-btns-group--inline fr-btns-group--sm">
      {REPORT_VIEWS.map((key) => (
        <li key={key}>
          <Button
            size="small"
            priority={key === query.vue ? "primary" : "secondary"}
            linkProps={{
              href: adminHref(
                { ...query, vue: key, signalements: 1 },
                "signalements",
              ),
              "aria-current": key === query.vue ? "page" : undefined,
            }}
          >
            {VIEWS[key]}
          </Button>
        </li>
      ))}
    </ul>
  );
}

async function Dashboard({
  searchParams,
}: Pick<PageProps<"/admin">, "searchParams">) {
  // Lue à chaque requête, jamais au build : l'heure aussi.
  await connection();
  const query = parseAdminQuery(await searchParams);
  const db = getDatabase();
  const now = new Date();
  const [overview, publications, deliveries, reports] = await Promise.all([
    readOverview(db),
    readDailyPublications(db, sinceDays(now, CHART_DAYS)),
    readRecentDeliveries(db, sliceOf(query.depots, DELIVERY_PAGE_SIZE)),
    readReports(db, query.vue, sliceOf(query.signalements, REPORT_PAGE_SIZE)),
  ]);
  const deliveryPages = pageCount(overview.deliveries, DELIVERY_PAGE_SIZE);
  const reportPages = pageCount(
    query.vue === "open" ? overview.openReports : overview.handledReports,
    REPORT_PAGE_SIZE,
  );
  return (
    <>
      <OverviewTiles overview={overview} />
      <h2>Publications des {CHART_DAYS} derniers jours</h2>
      <PublicationsChart days={fillDays(publications, now, CHART_DAYS)} />
      <h2 id="depots" className="fr-mt-6w">
        Derniers dépôts
      </h2>
      <DeliveriesTable
        caption={`Dépôts reçus, page ${query.depots} sur ${deliveryPages}`}
        rows={deliveries}
      />
      <AdminPagination
        count={deliveryPages}
        current={query.depots}
        href={(depots) => adminHref({ ...query, depots }, "depots")}
      />
      <h2 id="signalements" className="fr-mt-6w">
        Signalements
      </h2>
      <ViewLinks query={query} />
      <ReportsPanel
        caption={`Signalements : ${VIEWS[query.vue].toLowerCase()}, page ${query.signalements} sur ${reportPages}`}
        items={reports.map(toReportItem)}
      />
      <AdminPagination
        count={reportPages}
        current={query.signalements}
        href={(signalements) =>
          adminHref({ ...query, signalements }, "signalements")
        }
      />
    </>
  );
}

// Le pendant sur le site de ce que fait l'assistant Tchap : suivre les
// dépôts et trancher les signalements, même quand Tchap ne répond pas.
export default function Page({ searchParams }: PageProps<"/admin">) {
  return (
    <div className="fr-container fr-py-6w">
      <h1>Administration</h1>
      <AdminNav current="/admin" />
      <Suspense fallback={<p>Chargement…</p>}>
        <Dashboard searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
