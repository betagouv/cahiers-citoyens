import type { PageSearch } from "./search-params";
import { SEARCH_SOURCE_LABELS } from "./search-source";

// Ce que filtre un critère.
export type FilterName = "lieu" | "mot-clé" | "source";

export interface ActiveFilter {
  name: FilterName;
  value: string;
  // La même recherche sans ce critère, depuis la première page.
  remaining: PageSearch;
}

// Les critères d'une recherche, dans l'ordre du formulaire ; `placeLabel` vide
// sans lieu. Le mot-clé est la saisie, pas sa correction.
export function activeFilters(
  search: PageSearch,
  placeLabel: string,
): ActiveFilter[] {
  const { keyword, source } = search;
  function without(removed: Partial<PageSearch>): PageSearch {
    return { ...search, pageIndex: 1, ...removed };
  }
  const filters: ActiveFilter[] = [];
  if (placeLabel !== "") {
    filters.push({
      name: "lieu",
      value: placeLabel,
      remaining: without({ place: "" }),
    });
  }
  if (keyword !== "") {
    filters.push({
      name: "mot-clé",
      value: `« ${keyword} »`,
      remaining: without({ keyword: "" }),
    });
  }
  if (source !== "all") {
    filters.push({
      name: "source",
      value: SEARCH_SOURCE_LABELS[source],
      remaining: without({ source: "all" }),
    });
  }
  return filters;
}
