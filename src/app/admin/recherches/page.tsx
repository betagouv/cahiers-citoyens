import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Alert } from "@codegouvfr/react-dsfr/Alert";
import { Button } from "@codegouvfr/react-dsfr/Button";
import {
  ANALYTICS_PERIODS,
  type AnalyticsPeriod,
  type SearchAnalytics,
  parseAnalyticsPeriod,
  parseSiteAnalyticsConfig,
  readSearchAnalytics,
} from "@/lib/admin/search-analytics";
import { formatNumber } from "@/lib/format";
import { AdminNav } from "../_components/admin-nav";
import { DailyBars } from "../_components/daily-bars";
import { RankedTable } from "../_components/ranked-table";

export const metadata: Metadata = {
  title: "Recherches - Administration",
  robots: { index: false, follow: false },
};

function PeriodLinks({ days }: { days: AnalyticsPeriod }) {
  return (
    <ul className="fr-btns-group fr-btns-group--inline fr-btns-group--sm">
      {ANALYTICS_PERIODS.map((period) => (
        <li key={period}>
          <Button
            size="small"
            priority={period === days ? "primary" : "secondary"}
            linkProps={{
              href: `/admin/recherches?periode=${period}`,
              "aria-current": period === days ? "page" : undefined,
            }}
          >
            {`${period} jours`}
          </Button>
        </li>
      ))}
    </ul>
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
          <div
            className="fr-p-2w"
            style={{ border: "1px solid var(--border-default-grey)" }}
          >
            <dt className="fr-text--sm fr-mb-1v">{label}</dt>
            <dd className="fr-h3 fr-m-0">{value}</dd>
          </div>
        </div>
      ))}
    </dl>
  );
}

function Report({ analytics }: { analytics: SearchAnalytics }) {
  return (
    <>
      <Tiles analytics={analytics} />
      <h2>Visites par jour</h2>
      <DailyBars days={analytics.visits} unit={["visite", "visites"]} />
      <h2 className="fr-mt-6w">Recherches par mot-clé, par jour</h2>
      <DailyBars days={analytics.searches} unit={["recherche", "recherches"]} />
      <div className="fr-grid-row fr-grid-row--gutters fr-mt-4w">
        <div className="fr-col-12 fr-col-lg-6">
          <h2>Mots-clés les plus cherchés</h2>
          <RankedTable
            caption="Mots-clés les plus cherchés"
            labelHeader="Mot-clé"
            countHeader="Recherches"
            rows={analytics.keywords}
            empty="Aucune recherche par mot-clé."
          />
        </div>
        <div className="fr-col-12 fr-col-lg-6">
          <h2>Mots-clés sans résultat</h2>
          <RankedTable
            caption="Mots-clés sans résultat"
            labelHeader="Mot-clé"
            countHeader="Recherches"
            rows={analytics.noResultKeywords}
            empty="Aucune recherche sans résultat."
          />
        </div>
        <div className="fr-col-12 fr-col-lg-6">
          <h2>Sources cherchées</h2>
          <RankedTable
            caption="Recherches par source"
            labelHeader="Source"
            countHeader="Recherches"
            rows={analytics.sources}
            empty="Aucune source."
          />
        </div>
        <div className="fr-col-12 fr-col-lg-6">
          <h2>Issues et filtres</h2>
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
      <PeriodLinks days={days} />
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
    <div className="fr-container fr-py-6w">
      <h1>Recherches</h1>
      <AdminNav current="/admin/recherches" />
      <Suspense fallback={<p>Chargement des statistiques…</p>}>
        <Analytics searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
