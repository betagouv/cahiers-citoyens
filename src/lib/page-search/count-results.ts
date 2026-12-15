import {
  type DebateFilters,
  hasDebateFilters,
} from "@/lib/debate-search/debate-filters";
import { countContributions } from "@/lib/debate-search/list-contributions";
import { countPages } from "./count-pages";
import type { PlaceCodes } from "./place-codes";
import type { ResultCounts } from "./responses";
import type { SearchSource } from "./search-source";

interface CountedSearch extends DebateFilters {
  source: SearchSource;
  place: PlaceCodes | undefined;
  // Le mot cherché, déjà corrigé (`searchedKeyword`) ; vide : aucun.
  keyword: string;
}

// Les pages et les contributions que listera une recherche. La source non
// cherchée compte 0 ; thème et format ne filtrent que le Grand Débat. Sans
// aucun critère, 0 : rien n'est cherché.
export async function countResults({
  source,
  place,
  keyword,
  theme,
  format,
}: CountedSearch): Promise<ResultCounts> {
  const filters = source === "debate" ? { theme, format } : {};
  const nothingSearched =
    place === undefined && keyword === "" && !hasDebateFilters(filters);
  const [pageCount, contributionCount] = await Promise.all([
    source === "debate" ? 0 : countPages(place, keyword),
    source === "notebooks" || nothingSearched
      ? 0
      : countContributions(place, keyword, filters),
  ]);
  return { pageCount, contributionCount };
}
