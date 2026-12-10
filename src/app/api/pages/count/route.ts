import { countContributions } from "@/lib/debate-search/list-contributions";
import {
  badRequest,
  cachedJson,
  queryParam,
} from "@/lib/page-search/cached-json";
import { countPages } from "@/lib/page-search/count-pages";
import { parseKeyword } from "@/lib/page-search/keyword";
import { parseOptionalPlace } from "@/lib/page-search/place-codes";
import { parseSearchSource } from "@/lib/page-search/search-source";

// Nombre de pages et de contributions que listera
// `/search?place=…&q=…&source=…`, pour le bouton du formulaire. La source
// non cherchée compte 0.
export async function GET(request: Request) {
  const place = parseOptionalPlace(queryParam(request, "place"));
  if (place === "invalid") return badRequest("Lieu invalide");
  const keyword = parseKeyword(queryParam(request, "q"));
  const source = parseSearchSource(queryParam(request, "source"));
  const [pageCount, contributionCount] = await Promise.all([
    source === "debate" ? 0 : countPages(place, keyword),
    source === "notebooks" || (place === undefined && keyword === "")
      ? 0
      : countContributions(place, keyword),
  ]);
  return cachedJson({ pageCount, contributionCount });
}
