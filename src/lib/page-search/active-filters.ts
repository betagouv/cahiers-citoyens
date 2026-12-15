import { FORMAT_LABELS, THEME_LABELS } from "@/lib/debate-search/labels";
import type { PageSearch } from "./search-params";
import { SEARCH_SOURCE_LABELS } from "./search-source";

// Ce que filtre un critère.
export type FilterName = "lieu" | "mot-clé" | "source" | "thème" | "format";

export interface ActiveFilter {
  name: FilterName;
  value: string;
  // La même recherche sans ce critère, depuis la première page.
  remaining: PageSearch;
}

// Les critères d'une recherche, dans l'ordre du formulaire ; `placeLabel` vide
// sans lieu. Le mot-clé est la saisie, pas sa correction. Un cahier choisi
// n'a de sens que dans son lieu : il part avec lui. Retirer la source laisse
// thème et format dans la recherche : `parsePageSearch` les écarte et l'avis le dit,
// comme au changement de source dans le formulaire.
export function activeFilters(
  search: PageSearch,
  placeLabel: string,
): ActiveFilter[] {
  const { keyword, source, theme, format } = search;
  function without(removed: Partial<PageSearch>): PageSearch {
    return { ...search, pageIndex: 1, ...removed };
  }
  const filters: ActiveFilter[] = [];
  if (placeLabel !== "") {
    filters.push({
      name: "lieu",
      value: placeLabel,
      remaining: without({ place: "", notebookId: "" }),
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
  if (theme !== undefined) {
    filters.push({
      name: "thème",
      value: THEME_LABELS[theme],
      remaining: without({ theme: undefined }),
    });
  }
  if (format !== undefined) {
    filters.push({
      name: "format",
      value: FORMAT_LABELS[format],
      remaining: without({ format: undefined }),
    });
  }
  return filters;
}
