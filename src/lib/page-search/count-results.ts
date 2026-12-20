import { countContributions } from "@/lib/debate-search/list-contributions";
import { countPages } from "./count-pages";
import type { PlaceCodes } from "./place-codes";
import type { ResultCounts } from "./responses";
import { type SearchSource, includesPart } from "./search-source";

interface CountedSearch {
  source: SearchSource;
  place: PlaceCodes | undefined;
  // Le mot cherché, déjà corrigé (`searchedKeyword`) ; vide : aucun.
  keyword: string;
}

// Les pages, les contributions en ligne et les comptes rendus que listera une
// recherche. Une part hors de la source cherchée compte 0. Sans lieu ni
// mot-clé, 0 : rien n'est cherché. Chaque part est comptée seule, avec les
// mêmes arguments que la liste des résultats : les comptes mis en cache le
// temps d'une requête servent à tous.
export async function countResults({
  source,
  place,
  keyword,
}: CountedSearch): Promise<ResultCounts> {
  if (place === undefined && keyword === "") {
    return { pageCount: 0, contributionCount: 0, reportCount: 0 };
  }
  const [pageCount, contributionCount, reportCount] = await Promise.all([
    includesPart(source, "notebooks") ? countPages(place, keyword) : 0,
    includesPart(source, "contributions")
      ? countContributions(place, keyword, "contributions")
      : 0,
    includesPart(source, "reports")
      ? countContributions(place, keyword, "reports")
      : 0,
  ]);
  return { pageCount, contributionCount, reportCount };
}
