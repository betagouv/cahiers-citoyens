// Où chercher (`?source=`) : les cahiers citoyens, les contributions du Grand
// Débat, ou les deux.
export const SEARCH_SOURCES = ["all", "notebooks", "debate"] as const;
export type SearchSource = (typeof SEARCH_SOURCES)[number];

export const SEARCH_SOURCE_LABELS: Record<SearchSource, string> = {
  all: "Toutes les sources",
  notebooks: "Cahiers citoyens",
  debate: "Grand Débat",
};

function isSearchSource(value: string): value is SearchSource {
  return SEARCH_SOURCES.some((source) => source === value);
}

// Une valeur absente ou inconnue cherche partout.
export function parseSearchSource(raw: string): SearchSource {
  return isSearchSource(raw) ? raw : "all";
}
