import { parsePageNumber } from "@/lib/notebooks";
import { parseKeyword } from "./keyword";

type SearchParams = Record<string, string | string[] | undefined>;

export interface PageSearch {
  // Texte ou codes du lieu, tels que reçus ; vide : toute la France.
  place: string;
  keyword: string;
  pageIndex: number;
  // Cahier choisi parmi ceux d'une commune (`?notebook=`) ; vide : tous.
  notebookId: string;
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
  const { place, q, page, notebook } = params;
  if (place === undefined) return undefined;
  const notebookId = firstValue(notebook);
  return {
    place: firstValue(place),
    keyword: parseKeyword(q),
    pageIndex: parsePageNumber(page),
    notebookId: notebookId.length > MAX_NOTEBOOK_ID_LENGTH ? "" : notebookId,
  };
}

// Lien vers une page de résultats ; `place` toujours présent, pour rester une
// recherche par lieu et mot-clé.
export function pageSearchHref(
  placeCode: string,
  keyword: string,
  pageIndex: number,
  notebookId = "",
): string {
  const params = new URLSearchParams({ place: placeCode });
  if (keyword !== "") params.set("q", keyword);
  if (notebookId !== "") params.set("notebook", notebookId);
  if (pageIndex > 1) params.set("page", String(pageIndex));
  return `/search?${params}`;
}
