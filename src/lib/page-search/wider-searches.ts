import { type FilterName, activeFilters } from "./active-filters";
import { withoutQuotes } from "./keyword-query";
import { type PageSearch, hasCriteria } from "./search-params";

// Une recherche un peu plus large qu'une recherche sans résultat.
export interface WiderSearch {
  label: string;
  search: PageSearch;
}

const LABELS: Record<FilterName, (value: string) => string> = {
  lieu: () => "Chercher dans toute la France",
  "mot-clé": (value) => `Retirer le mot-clé ${value}`,
  source: () => "Chercher dans toutes les sources",
  thème: () => "Chercher dans tous les thèmes",
  format: () => "Chercher dans tous les formats",
};

// Les pistes pour élargir une recherche : sans guillemets, puis sans chacun de
// ses critères. Une piste qui ne chercherait plus rien est écartée, celle du
// mot-clé aussi quand les pages du lieu sont déjà montrées dessous.
export function widerSearches(
  search: PageSearch,
  placeLabel: string,
  placePagesShown: boolean,
): WiderSearch[] {
  const unquoted = withoutQuotes(search.keyword);
  const removals = activeFilters(search, placeLabel)
    .filter(({ name }) => name !== "mot-clé" || !placePagesShown)
    .map(({ name, value, remaining }) => ({
      label: LABELS[name](value),
      search: remaining,
    }));
  const widened =
    unquoted === search.keyword
      ? removals
      : [
          {
            label: "Chercher sans les guillemets",
            search: { ...search, keyword: unquoted, pageIndex: 1 },
          },
          ...removals,
        ];
  return widened.filter((wider) => hasCriteria(wider.search));
}
