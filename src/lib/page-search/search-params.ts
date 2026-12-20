import { parsePageNumber } from "@/lib/page-number";
import { parseKeyword } from "./keyword";
import { type SearchSource, parseSearchSource } from "./search-source";

type SearchParams = Record<string, string | string[] | undefined>;

// Résultats par page de la liste (`?per_page=`) ; le premier par défaut.
export const RESULTS_PER_PAGE = [10, 20, 50] as const;
export type ResultsPerPage = (typeof RESULTS_PER_PAGE)[number];

export interface PageSearch {
  // Texte ou codes du lieu, tels que reçus ; vide : toute la France.
  place: string;
  // Le mot-clé tel que saisi, même quand la recherche le corrige.
  keyword: string;
  // `?exact=1` : chercher le mot-clé tel que saisi, sans correction.
  exact: boolean;
  source: SearchSource;
  pageIndex: number;
  perPage: ResultsPerPage;
  // `?result=` : le rang (à partir de 1) du résultat lu seul, dans l'ordre de
  // la liste ; absent : la liste.
  result?: number;
}

// Ce qu'un lien garde du mot-clé : la saisie, jamais sa correction.
export type TypedKeyword = Pick<PageSearch, "keyword" | "exact">;

function firstValue(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return (value ?? "").trim();
}

// Une valeur absente ou inconnue vaut la première.
function parsePerPage(raw: string): ResultsPerPage {
  return (
    RESULTS_PER_PAGE.find((count) => String(count) === raw) ??
    RESULTS_PER_PAGE[0]
  );
}

// Le formulaire lieu et mot-clé envoie toujours `place`, même vide ; la barre
// de recherche, `q` seul, pour une question en langage courant.
export function parsePageSearch(params: SearchParams): PageSearch | undefined {
  const { place, q, exact, source, page, result } = params;
  if (place === undefined) return undefined;
  return {
    ...(result === undefined ? {} : { result: parsePageNumber(result) }),
    place: firstValue(place),
    keyword: parseKeyword(q),
    exact: firstValue(exact) === "1",
    source: parseSearchSource(firstValue(source)),
    pageIndex: parsePageNumber(page),
    perPage: parsePerPage(firstValue(params.per_page)),
  };
}

// Y a-t-il quelque chose à chercher ? Un lieu ou un mot-clé ; la source seule
// ne suffit pas.
export function hasCriteria({
  place,
  keyword,
}: Pick<PageSearch, "place" | "keyword">): boolean {
  return place !== "" || keyword !== "";
}

// Lien vers une page de résultats, l'inverse de `parsePageSearch` ; `place`
// toujours présent, pour rester une recherche par lieu et mot-clé.
export function pageSearchHref({
  place,
  keyword = "",
  exact = false,
  source = "all",
  perPage = RESULTS_PER_PAGE[0],
  pageIndex = 1,
  result,
}: Pick<PageSearch, "place"> & Partial<PageSearch>): string {
  const params = new URLSearchParams({ place });
  if (keyword !== "") params.set("q", keyword);
  if (keyword !== "" && exact) params.set("exact", "1");
  if (source !== "all") params.set("source", source);
  if (perPage !== RESULTS_PER_PAGE[0]) params.set("per_page", String(perPage));
  if (result !== undefined) params.set("result", String(result));
  else if (pageIndex > 1) params.set("page", String(pageIndex));
  return `/search?${params}`;
}
