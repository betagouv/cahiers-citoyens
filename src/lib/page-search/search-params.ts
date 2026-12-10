import { parsePageNumber } from "@/lib/notebooks";
import { parseKeyword } from "./keyword";
import { type SearchSource, parseSearchSource } from "./search-source";

type SearchParams = Record<string, string | string[] | undefined>;

// Lecture d'une commune : une page par écran, ou plusieurs pages à la suite.
export const READER_DISPLAYS = ["single", "continuous"] as const;
export type ReaderDisplay = (typeof READER_DISPLAYS)[number];

export interface PageSearch {
  // Texte ou codes du lieu, tels que reçus ; vide : toute la France.
  place: string;
  keyword: string;
  source: SearchSource;
  pageIndex: number;
  // Cahier choisi parmi ceux d'une commune (`?notebook=`) ; vide : tous.
  notebookId: string;
  // `?display=continuous` : pages à la suite ; sinon une page par écran.
  display: ReaderDisplay;
}

// Au-delà, ce n'est pas un identifiant de cahier : le filtre est ignoré.
const MAX_NOTEBOOK_ID_LENGTH = 200;

function firstValue(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return (value ?? "").trim();
}

// Le formulaire lieu et mot-clé envoie toujours `place`, même vide ; la barre
// de recherche, `q` seul, pour une question en langage courant.
export function parsePageSearch(params: SearchParams): PageSearch | undefined {
  const { place, q, source, page, notebook, display } = params;
  if (place === undefined) return undefined;
  const notebookId = firstValue(notebook);
  return {
    place: firstValue(place),
    keyword: parseKeyword(q),
    source: parseSearchSource(firstValue(source)),
    pageIndex: parsePageNumber(page),
    notebookId: notebookId.length > MAX_NOTEBOOK_ID_LENGTH ? "" : notebookId,
    display: firstValue(display) === "continuous" ? "continuous" : "single",
  };
}

// Lien vers une page de résultats ; `place` toujours présent, pour rester une
// recherche par lieu et mot-clé.
export function pageSearchHref(
  placeCode: string,
  keyword: string,
  pageIndex: number,
  notebookId = "",
  display: ReaderDisplay = "single",
  source: SearchSource = "all",
): string {
  const params = new URLSearchParams({ place: placeCode });
  if (keyword !== "") params.set("q", keyword);
  if (source !== "all") params.set("source", source);
  if (notebookId !== "") params.set("notebook", notebookId);
  if (display === "continuous") params.set("display", display);
  if (pageIndex > 1) params.set("page", String(pageIndex));
  return `/search?${params}`;
}
