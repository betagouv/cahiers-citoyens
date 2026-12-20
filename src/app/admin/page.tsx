import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { getDatabase } from "@/db/client";
import {
  readDailyPublications,
  readOverview,
  readPending,
  readRecentDeliveries,
  readReports,
} from "@/lib/admin/dashboard";
import { firstNameOf } from "@/lib/admin/labels";
import { fillDays, sinceDays } from "@/lib/admin/publication-days";
import { AdminHero } from "./_components/admin-hero";
import { BOX } from "./_components/admin-styles";
import { DeliveriesFeed } from "./_components/deliveries-feed";
import { HoldingsTiles } from "./_components/holdings-tiles";
import { PublicationsChart } from "./_components/publications-chart";
import { ReportsPanel } from "./_components/reports-panel";
import { TodoCards } from "./_components/todo-cards";
import { currentAdmin } from "./current-admin";
import { toReportItem } from "./report-items";

export const metadata: Metadata = {
  title: "Administration",
  robots: { index: false, follow: false },
};

const CHART_DAYS = 30;
const PENDING_DAYS = 7;
const FEED_SIZE = 4;
const SHOWN_REPORTS = 5;

function SectionLink({ href, children }: { href: string; children: string }) {
  return (
    <a
      href={href}
      className="fr-link fr-link--sm fr-icon-arrow-right-line fr-link--icon-right"
    >
      {children}
    </a>
  );
}

async function Dashboard() {
  // Lue à chaque requête, jamais au build : l'heure aussi.
  await connection();
  const db = getDatabase();
  const now = new Date();
  const [overview, pending, publications, deliveries, reports] =
    await Promise.all([
      readOverview(db),
      readPending(db, sinceDays(now, PENDING_DAYS)),
      readDailyPublications(db, sinceDays(now, CHART_DAYS)),
      readRecentDeliveries(db, { limit: FEED_SIZE, offset: 0 }),
      readReports(db, "open", { limit: SHOWN_REPORTS, offset: 0 }),
    ]);
  const days = fillDays(publications, now, CHART_DAYS);
  return (
    <>
      <TodoCards overview={overview} pending={pending} now={now} />
      <div className="fr-container fr-my-6w">
        <HoldingsTiles
          overview={overview}
          recentNotebooks={days.reduce((sum, { created }) => sum + created, 0)}
        />
        <div className="fr-grid-row fr-grid-row--gutters fr-mt-3w">
          <section className="fr-col-12 fr-col-lg-7">
            <div className={BOX}>
              <h2 className="fr-h5">
                Publications, {CHART_DAYS} derniers jours
              </h2>
              <PublicationsChart days={days} />
            </div>
          </section>
          <section className="fr-col-12 fr-col-lg-5">
            <div className={BOX}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="fr-h5 fr-mb-0">Derniers dépôts</h2>
                <SectionLink href="/admin/depots">Tous les dépôts</SectionLink>
              </div>
              <DeliveriesFeed rows={deliveries} />
            </div>
          </section>
        </div>
      </div>
      <section className="fr-py-6w bg-[var(--background-alt-grey)]">
        <div className="fr-container">
          <div className="fr-mb-3w flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="fr-mb-0">Signalements à traiter</h2>
            <SectionLink href="/admin/signalements">
              Tous les signalements
            </SectionLink>
          </div>
          <ReportsPanel items={reports.map(toReportItem)} />
        </div>
      </section>
    </>
  );
}

// « Bonjour Camille » quand l'adresse connectée commence par un prénom.
async function Greeting() {
  const admin = await currentAdmin();
  const firstName =
    admin?.mode === "accounts" ? firstNameOf(admin.handler) : undefined;
  return firstName === undefined ? "Administration" : `Bonjour ${firstName}`;
}

// Le pendant sur le site de ce que fait l'assistant Tchap : suivre les
// dépôts et trancher les signalements, même quand Tchap ne répond pas.
export default function Page() {
  return (
    <>
      <AdminHero
        title={
          <Suspense fallback="Administration">
            <Greeting />
          </Suspense>
        }
        lead="Dépôts, signalements et recherches du site, sans passer par Tchap."
        current="/admin"
        overlap
      />
      <Suspense fallback={<p className="fr-container fr-py-6w">Chargement…</p>}>
        <Dashboard />
      </Suspense>
    </>
  );
}
