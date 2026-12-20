import type { ResolvedPlace } from "@/lib/page-search/find-place";
import { countResults } from "@/lib/page-search/count-results";
import type { PageSearch } from "@/lib/page-search/search-params";

// Les résultats qu'annonce la page de résultats. `countResults` compte chaque
// part comme elle, avec les mêmes arguments : ses comptes, mis en cache le
// temps d'une requête, servent sans refaire à la base un compte parfois lent.
export async function countShownResults(
  place: ResolvedPlace | undefined,
  { source }: PageSearch,
  keyword: string,
): Promise<number> {
  const { pageCount, contributionCount, reportCount } = await countResults({
    source,
    place: place?.codes,
    keyword,
  });
  return pageCount + contributionCount + reportCount;
}
