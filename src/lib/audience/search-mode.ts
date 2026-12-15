import { parsePageSearch } from "@/lib/page-search/search-params";

// Ce que montre une adresse `/search`, dans l'ordre de `SearchSection` :
// les pages d'un thème, une recherche par mot-clé, une recherche sans mot-clé
// (lieu, filtres), ou une question en langage courant.
export type SearchMode = "theme" | "keyword" | "browse" | "question";

export function searchMode(url: string): SearchMode | undefined {
  const { pathname, searchParams } = new URL(url);
  if (pathname !== "/search") return undefined;
  if (searchParams.has("in")) return "theme";
  const search = parsePageSearch({
    place: searchParams.get("place") ?? undefined,
    q: searchParams.get("q") ?? undefined,
  });
  if (search === undefined) return "question";
  return search.keyword === "" ? "browse" : "keyword";
}
