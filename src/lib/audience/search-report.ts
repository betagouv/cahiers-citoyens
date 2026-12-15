import type { MatomoCommand } from "@/lib/matomo";
import { THEME_SLUGS, FORMAT_SLUGS } from "@/lib/debate-search/debate-filters";
import { parseKeywordQuery } from "@/lib/page-search/keyword-query";
import type { PlaceCodes } from "@/lib/page-search/place-codes";
import type { PageSearch } from "@/lib/page-search/search-params";
import type { SearchSource } from "@/lib/page-search/search-source";

// Les noms ci-dessous sont ceux des rapports Matomo, décrits dans
// docs/search-analytics.md : en changer un coupe ses statistiques en deux.
const SOURCE_NAMES: Record<SearchSource, string> = {
  all: "Toutes les sources",
  notebooks: "Cahiers citoyens",
  debate: "Grand Débat",
};

const OUTCOME_ACTIONS = {
  browse: "Sans mot-clé",
  question: "Question",
  "unknown-place": "Lieu inconnu",
} as const;

export interface UsedFilter {
  action: string;
  name: string;
}

// Ce que le serveur dit d'une recherche au navigateur. `key` distingue deux
// recherches ; la pagination et l'affichage n'y entrent pas. Elle ne sert que
// dans la page, rien ne l'envoie.
export type SearchReport =
  | {
      kind: "keyword";
      key: string;
      // Déjà passé par `safeKeyword`.
      keyword: string;
      source: SearchSource;
      resultCount: number;
      filters: readonly UsedFilter[];
    }
  | {
      kind: keyof typeof OUTCOME_ACTIONS;
      key: string;
      hasResults: boolean;
      filters: readonly UsedFilter[];
    };

// Les filtres actifs d'une recherche par lieu et mot-clé. Du lieu, seulement
// sa nature : l'adresse de la page porte déjà son code.
export function usedFilters(
  search: PageSearch,
  place: PlaceCodes | undefined,
): UsedFilter[] {
  const { keyword, exact, source, theme, format } = search;
  const filters: UsedFilter[] = [];
  if (place !== undefined) {
    const name = place.kind === "municipality" ? "Commune" : "Département";
    filters.push({ action: "Lieu", name });
  }
  if (source !== "all") {
    filters.push({ action: "Source", name: SOURCE_NAMES[source] });
  }
  if (theme !== undefined) {
    filters.push({ action: "Thème", name: THEME_SLUGS[theme] });
  }
  if (format !== undefined) {
    filters.push({ action: "Format", name: FORMAT_SLUGS[format] });
  }
  if (parseKeywordQuery(keyword).terms.some(({ kind }) => kind === "phrase")) {
    filters.push({ action: "Expression exacte", name: "Oui" });
  }
  if (keyword !== "" && exact) {
    filters.push({ action: "Correction refusée", name: "Oui" });
  }
  return filters;
}

// La recherche interne de Matomo, qui tient lieu de page vue. 0 résultat la
// range dans « Mots-clés sans résultat ».
export function siteSearchCommand(
  report: SearchReport,
): MatomoCommand | undefined {
  if (report.kind !== "keyword") return undefined;
  const { keyword, source, resultCount } = report;
  return ["trackSiteSearch", keyword, SOURCE_NAMES[source], resultCount];
}

// Les événements d'une recherche, en plus de sa page vue ou de sa recherche
// interne.
export function eventCommands(report: SearchReport): MatomoCommand[] {
  const filters = report.filters.map(({ action, name }): MatomoCommand => [
    "trackEvent",
    "Filtre de recherche",
    action,
    name,
  ]);
  if (report.kind === "keyword") return filters;
  const outcome = report.hasResults ? "Avec résultat" : "Sans résultat";
  return [
    ["trackEvent", "Recherche", OUTCOME_ACTIONS[report.kind], outcome],
    ...filters,
  ];
}
