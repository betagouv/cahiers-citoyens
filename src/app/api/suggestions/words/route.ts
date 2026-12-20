import {
  badRequest,
  cachedJson,
  queryParam,
} from "@/lib/page-search/cached-json";
import { parseOptionalPlace } from "@/lib/page-search/place-codes";
import { parseSearchSource } from "@/lib/page-search/search-source";
import { suggestKeywords } from "@/lib/page-search/suggest-keywords";

// Propositions du champ « Mot-clé » : `?q=retr&place=71106&source=reports`,
// `place` facultatif (France entière), `source` par défaut toutes.
export async function GET(request: Request) {
  const place = parseOptionalPlace(queryParam(request, "place"));
  if (place === "invalid") return badRequest("Lieu invalide");
  const suggestions = await suggestKeywords(
    queryParam(request, "q"),
    place,
    parseSearchSource(queryParam(request, "source")),
  );
  return cachedJson({ suggestions });
}
