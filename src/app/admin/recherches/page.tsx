import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Alert } from "@codegouvfr/react-dsfr/Alert";
import {
  ANALYTICS_PERIODS,
  type AnalyticsPeriod,
  type SearchAnalytics,
  parseAnalyticsPeriod,
  parseSiteAnalyticsConfig,
  readSearchAnalytics,
} from "@/lib/admin/search-analytics";
import { formatNumber } from "@/lib/format";
import { AdminHero } from "../_components/admin-hero";
import { BOX } from "../_components/admin-styles";
import { DailyChart } from "../_components/daily-chart";
import { LinkSegments } from "../_components/link-segments";
import { RankedTable } from "../_components/ranked-table";

export const metadata: Metadata = {
  title: "Recherches - Administration",
  robots: { index: false, follow: false },
};

function PeriodSegments({ days }: { days: AnalyticsPeriod }) {
  return (
    <LinkSegments
      legend="Période"
      segments={ANALYTICS_PERIODS.map((period) => ({
        label: `${period} jours`,
        href: `/admin/recherches?periode=${period}`,
        active: period === days,
      }))}
    />
  );
}

function sum(rows: { value: number }[]): number {
  return rows.reduce((total, { value }) => total + value, 0);
}

function Tiles({ analytics }: { analytics: SearchAnalytics }) {
  const searches = sum(analytics.searches);
  const failed = analytics.noResultKeywords.reduce(
    (total, { count }) => total + count,
    0,
  );
  const tiles: [string, string][] = [
    ["Visites", formatNumber(sum(analytics.visits))],
    ["Recherches par mot-clé", formatNumber(searches)],
    [
      "Mots-clés différents (30 premiers)",
      formatNumber(analytics.keywords.length),
    ],
    [
      "Recherches sans résultat",
      searches === 0
        ? "0"
        : `${formatNumber(Math.round((failed / searches) * 100))} %`,
    ],
  ];
  return (
    <dl className="fr-grid-row fr-grid-row--gutters fr-mb-4w">
      {tiles.map(([label, value]) => (
        <div key={label} className="fr-col-6 fr-col-md-3">
          <div className={`${BOX} !p-5`}>
            <dt className="fr-text--sm fr-mb-1v">{label}</dt>
            <dd className="fr-h3 fr-m-0">{value}</dd>
          </div>
        </div>
      ))}
    </dl>
  );
}

function DailyCharts({ analytics }: { analytics: SearchAnalytics }) {
  return (
    <div className="fr-grid-row fr-grid-row--gutters">
      <section className="fr-col-12 fr-col-lg-6">
        <div className={BOX}>
          <h2 className="fr-h5">Visites par jour</h2>
          <DailyChart days={analytics.visits} unit={["visite", "visites"]} />
        </div>
      </section>
      <section className="fr-col-12 fr-col-lg-6">
        <div className={BOX}>
          <h2 className="fr-h5">Recherches par mot-clé, par jour</h2>
          <DailyChart
            days={analytics.searches}
            unit={["recherche", "recherches"]}
          />
        </div>
      </section>
    </div>
  );
}

function Report({ analytics }: { analytics: SearchAnalytics }) {
  return (
    <>
      <Tiles analytics={analytics} />
      <DailyCharts analytics={analytics} />
      <div className="fr-grid-row fr-grid-row--gutters fr-mt-4w">
        <div className="fr-col-12 fr-col-lg-6">
          <h2 className="fr-h5">Mots-clés les plus cherchés</h2>
          <RankedTable
            caption="Mots-clés les plus cherchés"
            labelHeader="Mot-clé"
            countHeader="Recherches"
            rows={analytics.keywords}
            empty="Aucune recherche par mot-clé."
          />
        </div>
        <div className="fr-col-12 fr-col-lg-6">
          <h2 className="fr-h5">Mots-clés sans résultat</h2>
          <RankedTable
            caption="Mots-clés sans résultat"
            labelHeader="Mot-clé"
            countHeader="Recherches"
            rows={analytics.noResultKeywords}
            empty="Aucune recherche sans résultat."
          />
        </div>
        <div className="fr-col-12 fr-col-lg-6">
          <h2 className="fr-h5">Sources cherchées</h2>
          <RankedTable
            caption="Recherches par source"
            labelHeader="Source"
            countHeader="Recherches"
            rows={analytics.sources}
            empty="Aucune source."
          />
        </div>
        <div className="fr-col-12 fr-col-lg-6">
          <h2 className="fr-h5">Issues et filtres</h2>
          <RankedTable
            caption="Issues des recherches et filtres utilisés"
            labelHeader="Événement"
            countHeader="Fois"
            rows={analytics.events}
            empty="Aucun événement."
          />
        </div>
      </div>
      <p className="fr-text--sm fr-mt-4w">
        Les mots-clés rares ou personnels arrivent sous l’étiquette « (mot rare
        ou inconnu) » : le site ne les envoie jamais à Matomo.
      </p>
    </>
  );
}

async function Analytics({
  searchParams,
}: Pick<PageProps<"/admin/recherches">, "searchParams">) {
  await connection();
  const days = parseAnalyticsPeriod((await searchParams).periode);
  const config = parseSiteAnalyticsConfig(process.env);
  if (config === undefined) {
    return (
      <Alert
        severity="info"
        title="Statistiques indisponibles"
        description="Le site n’a pas d’accès en lecture à Matomo : il faut poser NEXT_PUBLIC_MATOMO_URL, NEXT_PUBLIC_MATOMO_SITE_ID et MATOMO_TOKEN sur l’app du site."
      />
    );
  }
  const outcome = await readSearchAnalytics(config, days, fetch);
  return (
    <>
      <div className="fr-mb-3w flex justify-end">
        <PeriodSegments days={days} />
      </div>
      {outcome.status === "error" ? (
        <Alert
          severity="error"
          title="Matomo ne répond pas"
          description={`Réessayez dans un moment. Détail : ${outcome.error}`}
        />
      ) : (
        <Report analytics={outcome.analytics} />
      )}
    </>
  );
}

// Ce que les visiteurs cherchent, tiré de la mesure d'audience
// (docs/search-analytics.md).
export default function Page({ searchParams }: PageProps<"/admin/recherches">) {
  return (
    <>
      <AdminHero
        title="Recherches"
        lead="Ce que les visiteurs cherchent, d’après la mesure d’audience."
        current="/admin/recherches"
      />
      <div className="fr-container fr-py-6w">
        <Suspense fallback={<p>Chargement des statistiques…</p>}>
          <Analytics searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}
