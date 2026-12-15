import {
  type DebateFilters,
  debateFilterParams,
  hasDebateFilters,
  parseDebateFilters,
} from "@/lib/debate-search/debate-filters";
import { parsePageNumber } from "@/lib/page-number";
import { parseKeyword } from "./keyword";
import { type SearchSource, parseSearchSource } from "./search-source";

type SearchParams = Record<string, string | string[] | undefined>;

// Lecture d'une commune : une page par écran, ou plusieurs pages à la suite.
export const READER_DISPLAYS = ["single", "continuous"] as const;
export type ReaderDisplay = (typeof READER_DISPLAYS)[number];

// Thème et format (`?theme=`, `?format=`) n'existent qu'avec la source Grand
// Débat.
export interface PageSearch extends DebateFilters {
  // Texte ou codes du lieu, tels que reçus ; vide : toute la France.
  place: string;
  // Le mot-clé tel que saisi, même quand la recherche le corrige.
  keyword: string;
  // `?exact=1` : chercher le mot-clé tel que saisi, sans correction.
  exact: boolean;
  source: SearchSource;
  pageIndex: number;
  // Cahier choisi parmi ceux d'une commune (`?notebook=`) ; vide : tous.
  notebookId: string;
  // `?display=continuous` : pages à la suite ; sinon une page par écran.
  display: ReaderDisplay;
  // L'URL portait un thème ou un format sans le Grand Débat : ils ne filtrent
  // pas, et la page le dit.
  filtersRemoved?: boolean;
}

// Ce qu'un lien garde du mot-clé : la saisie, jamais sa correction.
export type TypedKeyword = Pick<PageSearch, "keyword" | "exact">;

// Au-delà, ce n'est pas un identifiant de cahier : le filtre est ignoré.
const MAX_NOTEBOOK_ID_LENGTH = 200;

function firstValue(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return (value ?? "").trim();
}

function parseSourceAndFilters({ source, theme, format }: SearchParams) {
  const parsedSource = parseSearchSource(firstValue(source));
  const filters = parseDebateFilters({
    theme: firstValue(theme),
    format: firstValue(format),
  });
  return parsedSource === "debate"
    ? { source: parsedSource, ...filters }
    : {
        source: parsedSource,
        filtersRemoved: hasDebateFilters(filters),
      };
}

// Le formulaire lieu et mot-clé envoie toujours `place`, même vide ; la barre
// de recherche, `q` seul, pour une question en langage courant.
export function parsePageSearch(params: SearchParams): PageSearch | undefined {
  const { place, q, exact, page, notebook, display } = params;
  if (place === undefined) return undefined;
  const notebookId = firstValue(notebook);
  return {
    place: firstValue(place),
    keyword: parseKeyword(q),
    exact: firstValue(exact) === "1",
    ...parseSourceAndFilters(params),
    pageIndex: parsePageNumber(page),
    notebookId: notebookId.length > MAX_NOTEBOOK_ID_LENGTH ? "" : notebookId,
    display: firstValue(display) === "continuous" ? "continuous" : "single",
  };
}

// Y a-t-il quelque chose à chercher ? Un lieu, un mot-clé, ou un thème ou un
// format du Grand Débat. La source seule ne suffit pas.
export function hasCriteria({
  place,
  keyword,
  source,
  ...filters
}: Pick<PageSearch, "place" | "keyword" | "source"> & DebateFilters): boolean {
  return (
    place !== "" ||
    keyword !== "" ||
    (source === "debate" && hasDebateFilters(filters))
  );
}

// Lien vers une page de résultats, l'inverse de `parsePageSearch` ; `place`
// toujours présent, pour rester une recherche par lieu et mot-clé.
export function pageSearchHref({
  place,
  keyword = "",
  exact = false,
  source = "all",
  theme,
  format,
  notebookId = "",
  display = "single",
  pageIndex = 1,
}: Pick<PageSearch, "place"> & Partial<PageSearch>): string {
  const params = new URLSearchParams({ place });
  if (keyword !== "") params.set("q", keyword);
  if (keyword !== "" && exact) params.set("exact", "1");
  if (source !== "all") params.set("source", source);
  for (const [name, value] of debateFilterParams({ theme, format })) {
    params.set(name, value);
  }
  if (notebookId !== "") params.set("notebook", notebookId);
  if (display === "continuous") params.set("display", display);
  if (pageIndex > 1) params.set("page", String(pageIndex));
  return `/search?${params}`;
}
