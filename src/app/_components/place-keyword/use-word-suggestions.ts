"use client";

import { foldAccents } from "@/lib/page-search/fold-accents";
import { parseWordSuggestions } from "@/lib/page-search/responses";
import type { KeywordSuggestion } from "@/lib/page-search/keyword-suggestion";
import type { SearchSource } from "@/lib/page-search/search-source";
import { MIN_WORD_PREFIX_LENGTH } from "@/lib/page-search/word-suggestion";
import { useDebouncedJson } from "./use-debounced-json";

export interface WordSuggestions {
  typed: string;
  // `undefined` : rien à proposer (saisie trop courte) ou erreur.
  data: KeywordSuggestion[] | undefined;
  loading: boolean;
}

function suggestionsUrl(
  typed: string,
  placeCode: string | undefined,
  source: SearchSource,
) {
  if (foldAccents(typed).length < MIN_WORD_PREFIX_LENGTH) return null;
  const params = new URLSearchParams({ q: typed });
  if (placeCode !== undefined) params.set("place", placeCode);
  if (source !== "all") params.set("source", source);
  return `/api/suggestions/words?${params}`;
}

// Les mots qui commencent par la saisie, dans le lieu et la source choisis. Lus par le
// champ « Mot-clé » pour sa liste, et par le formulaire pour savoir si la
// saisie est un mot entier.
export function useWordSuggestions(
  value: string,
  placeCode: string | undefined,
  source: SearchSource = "notebooks",
): WordSuggestions {
  const typed = value.trim();
  const url = suggestionsUrl(typed, placeCode, source);
  const { data, loading } = useDebouncedJson(url, parseWordSuggestions);
  return { typed, data: url === null ? undefined : data, loading };
}
