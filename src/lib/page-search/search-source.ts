// Où chercher (`?source=`) : les cahiers citoyens, les contributions en ligne
// du Grand Débat, ses comptes rendus de réunions locales, ou tout à la fois.
export const SEARCH_SOURCES = [
  "all",
  "notebooks",
  "contributions",
  "reports",
] as const;
export type SearchSource = (typeof SEARCH_SOURCES)[number];

// Les sources tirées du Grand Débat.
export type DebateSource = Extract<SearchSource, "contributions" | "reports">;

export const SEARCH_SOURCE_LABELS: Record<SearchSource, string> = {
  all: "Toutes les sources",
  notebooks: "Cahiers citoyens",
  contributions: "Contributions en ligne",
  reports: "Comptes rendus de réunions locales",
};

function isSearchSource(value: string): value is SearchSource {
  return SEARCH_SOURCES.some((source) => source === value);
}

// Une valeur absente ou inconnue, dont l'ancienne `debate`, cherche partout.
export function parseSearchSource(raw: string): SearchSource {
  return isSearchSource(raw) ? raw : "all";
}

// Une part de la liste des résultats : chaque source sauf « toutes ».
export type SourcePart = Exclude<SearchSource, "all">;

// La source montre-t-elle cette part des résultats ?
export function includesPart(source: SearchSource, part: SourcePart): boolean {
  return source === "all" || source === part;
}

// La source montre-t-elle les pages des cahiers ?
export function includesNotebooks(source: SearchSource): boolean {
  return includesPart(source, "notebooks");
}
