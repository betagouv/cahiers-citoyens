import { parseDebateFilters } from "@/lib/debate-search/debate-filters";
import {
  badRequest,
  cachedJson,
  queryParam,
} from "@/lib/page-search/cached-json";
import { countResults } from "@/lib/page-search/count-results";
import { parseKeyword } from "@/lib/page-search/keyword";
import { parseOptionalPlace } from "@/lib/page-search/place-codes";
import { searchedKeyword } from "@/lib/page-search/searched-keyword";
import { parseSearchSource } from "@/lib/page-search/search-source";

// Nombre de pages et de contributions que listera
// `/search?place=…&q=…&source=…&theme=…&format=…`, pour le bouton du
// formulaire. Le mot-clé est corrigé comme par la page de résultats, sauf avec
// `exact=1`.
export async function GET(request: Request) {
  const place = parseOptionalPlace(queryParam(request, "place"));
  if (place === "invalid") return badRequest("Lieu invalide");
  const keyword = await searchedKeyword(
    parseKeyword(queryParam(request, "q")),
    queryParam(request, "exact") === "1",
  );
  return cachedJson(
    await countResults({
      source: parseSearchSource(queryParam(request, "source")),
      place,
      keyword,
      ...parseDebateFilters({
        theme: queryParam(request, "theme"),
        format: queryParam(request, "format"),
      }),
    }),
  );
}
