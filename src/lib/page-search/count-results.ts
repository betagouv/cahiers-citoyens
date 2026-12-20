import { countContributions } from "@/lib/debate-search/list-contributions";
import { countPages } from "./count-pages";
import type { PlaceCodes } from "./place-codes";
import type { ResultCounts } from "./responses";
import type { SearchSource } from "./search-source";

interface CountedSearch {
  source: SearchSource;
  place: PlaceCodes | undefined;
  // Le mot cherché, déjà corrigé (`searchedKeyword`) ; vide : aucun.
  keyword: string;
}

// Les pages et les contributions que listera une recherche. Une source non
// cherchée compte 0. Sans lieu ni mot-clé, 0 : rien n'est cherché.
export async function countResults({
  source,
  place,
  keyword,
}: CountedSearch): Promise<ResultCounts> {
  if (place === undefined && keyword === "") {
    return { pageCount: 0, contributionCount: 0 };
  }
  const debateSource =
    source === "contributions" || source === "reports" ? source : undefined;
  const [pageCount, contributionCount] = await Promise.all([
    source === "all" || source === "notebooks" ? countPages(place, keyword) : 0,
    source === "notebooks"
      ? 0
      : countContributions(place, keyword, debateSource),
  ]);
  return { pageCount, contributionCount };
}
