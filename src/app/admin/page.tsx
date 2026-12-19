import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Button } from "@codegouvfr/react-dsfr/Button";
import { getDatabase } from "@/db/client";
import { isAdminEnabled } from "@/lib/admin/admin-access";
import {
  REPORT_VIEWS,
  type ReportView,
  parseReportView,
  readDailyPublications,
  readOverview,
  readRecentDeliveries,
  readReports,
} from "@/lib/admin/dashboard";
import { fillDays, sinceDays } from "@/lib/admin/publication-days";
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
const DELIVERY_LIMIT = 20;
const REPORT_LIMIT = 100;

const VIEWS: Record<ReportView, string> = {
  open: "À traiter",
  handled: "Historique",
};

function ViewLinks({ view }: { view: ReportView }) {
  return (
    <ul className="fr-btns-group fr-btns-group--inline fr-btns-group--sm">
      {REPORT_VIEWS.map((key) => (
        <li key={key}>
          <Button
            size="small"
            priority={key === view ? "primary" : "secondary"}
            linkProps={{
              href: `/admin?vue=${key}#signalements`,
              "aria-current": key === view ? "page" : undefined,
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
  // Lue à chaque requête, jamais au build : l'heure et la variable aussi.
  await connection();
  // `proxy.ts` répond déjà 404 ; ceci garde la page fermée sans lui.
  if (!isAdminEnabled(process.env)) notFound();
  const view = parseReportView((await searchParams).vue);
  const db = getDatabase();
  const now = new Date();
  const [overview, publications, deliveries, reports] = await Promise.all([
    readOverview(db),
    readDailyPublications(db, sinceDays(now, CHART_DAYS)),
    readRecentDeliveries(db, DELIVERY_LIMIT),
    readReports(db, view, REPORT_LIMIT),
  ]);
  return (
    <>
      <OverviewTiles overview={overview} />
      <h2>Publications des {CHART_DAYS} derniers jours</h2>
      <PublicationsChart days={fillDays(publications, now, CHART_DAYS)} />
      <h2 className="fr-mt-6w">Derniers dépôts</h2>
      <DeliveriesTable rows={deliveries} />
      <h2 id="signalements" className="fr-mt-6w">
        Signalements
      </h2>
      <ViewLinks view={view} />
      <ReportsPanel
        caption={`Signalements : ${VIEWS[view].toLowerCase()} (${REPORT_LIMIT} au plus)`}
        items={reports.map(toReportItem)}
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
      <Suspense fallback={<p>Chargement…</p>}>
        <Dashboard searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
