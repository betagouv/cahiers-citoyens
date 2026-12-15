import { parseDebateFilters } from "@/lib/debate-search/debate-filters";
import { countContributions } from "@/lib/debate-search/list-contributions";
import {
  badRequest,
  cachedJson,
  queryParam,
} from "@/lib/page-search/cached-json";
import { countPages } from "@/lib/page-search/count-pages";
import { parseKeyword } from "@/lib/page-search/keyword";
import { parseOptionalPlace } from "@/lib/page-search/place-codes";
import { searchedKeyword } from "@/lib/page-search/searched-keyword";
import { parseSearchSource } from "@/lib/page-search/search-source";

// Nombre de pages et de contributions que listera
// `/search?place=…&q=…&source=…&theme=…&format=…`, pour le bouton du
// formulaire. La source non cherchée compte 0 ; thème et format ne filtrent
// que le Grand Débat. Le mot-clé est corrigé comme par la page de
// résultats, sauf avec `exact=1`.
export async function GET(request: Request) {
  const place = parseOptionalPlace(queryParam(request, "place"));
  if (place === "invalid") return badRequest("Lieu invalide");
  const keyword = await searchedKeyword(
    parseKeyword(queryParam(request, "q")),
    queryParam(request, "exact") === "1",
  );
  const source = parseSearchSource(queryParam(request, "source"));
  const filters =
    source === "debate"
      ? parseDebateFilters({
          theme: queryParam(request, "theme"),
          format: queryParam(request, "format"),
        })
      : {};
  const [pageCount, contributionCount] = await Promise.all([
    source === "debate" ? 0 : countPages(place, keyword),
    source === "notebooks" || (place === undefined && keyword === "")
      ? 0
      : countContributions(place, keyword, filters),
  ]);
  return cachedJson({ pageCount, contributionCount });
}
