import type { ResolvedPlace } from "@/lib/page-search/find-place";
import { countResults } from "@/lib/page-search/count-results";
import { listPlaceNotebooks } from "@/lib/page-search/place-notebooks";
import type { PageSearch } from "@/lib/page-search/search-params";

// Pages et contributions qu'annonce la page de résultats. Elle a déjà appelé
// les mêmes fonctions, mises en cache le temps d'une requête : une autre
// ferait refaire à la base un compte parfois lent.
export async function countShownResults(
  place: ResolvedPlace | undefined,
  { source, theme, format }: PageSearch,
  keyword: string,
): Promise<number> {
  if (source === "notebooks" && place !== undefined) {
    const notebooks = await listPlaceNotebooks(place.codes, keyword);
    return notebooks.reduce((sum, { pageCount }) => sum + pageCount, 0);
  }
  const { pageCount, contributionCount } = await countResults({
    source,
    place: place?.codes,
    keyword,
    theme,
    format,
  });
  return pageCount + contributionCount;
}
