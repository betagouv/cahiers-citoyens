import {
  type DebateWordCount,
  suggestDebateWords,
} from "@/lib/debate-search/suggest-debate-words";
import { foldAccents } from "./fold-accents";
import type { KeywordSuggestion } from "./keyword-suggestion";
import { likePrefix } from "./like-prefix";
import type { PlaceCodes } from "./place-codes";
import type { SearchSource } from "./search-source";
import {
  MAX_WORD_SUGGESTIONS,
  type PageWordSuggestion,
  suggestWords,
} from "./suggest-words";
import { MIN_WORD_PREFIX_LENGTH } from "./word-suggestion";

function total(suggestion: KeywordSuggestion): number {
  return suggestion.pageCount + suggestion.contributionCount;
}

// Les mots des deux sources réunis par racine, les plus fréquents d'abord.
// Une racine garde la forme écrite des pages, sinon celle des contributions :
// ses deux comptes sont ceux que listera la recherche de cette forme.
function mergeKeywordSuggestions(
  pages: readonly PageWordSuggestion[],
  contributions: readonly DebateWordCount[],
): KeywordSuggestion[] {
  const byStem = new Map<string, KeywordSuggestion>();
  for (const { word, stem, pageCount } of pages) {
    byStem.set(stem, { word, pageCount, contributionCount: 0 });
  }
  for (const { word, stem, contributionCount } of contributions) {
    const fromPages = byStem.get(stem);
    byStem.set(stem, {
      word: fromPages?.word ?? word,
      pageCount: fromPages?.pageCount ?? 0,
      contributionCount,
    });
  }
  return [...byStem.values()]
    .sort((a, b) => total(b) - total(a) || a.word.localeCompare(b.word))
    .slice(0, MAX_WORD_SUGGESTIONS);
}

// Les mots proposés au champ « Mot-clé » pour la source choisie : ceux des
// pages, ceux des contributions, ou les deux réunis.
export async function suggestKeywords(
  value: string,
  place: PlaceCodes | undefined,
  source: SearchSource,
): Promise<KeywordSuggestion[]> {
  const prefix = foldAccents(value.trim());
  if (prefix.length < MIN_WORD_PREFIX_LENGTH) return [];
  const [pages, contributions] = await Promise.all([
    source === "all" || source === "notebooks"
      ? suggestWords(value, place)
      : [],
    source === "notebooks" ? [] : suggestDebateWords(likePrefix(prefix), place),
  ]);
  return mergeKeywordSuggestions(pages, contributions);
}
