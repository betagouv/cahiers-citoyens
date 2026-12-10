import { suggestDebateWords } from "@/lib/debate-search/suggest-debate-words";
import { foldAccents } from "./fold-accents";
import type { KeywordSuggestion } from "./keyword-suggestion";
import { likePrefix } from "./like-prefix";
import type { PlaceCodes } from "./place-codes";
import type { SearchSource } from "./search-source";
import { MAX_WORD_SUGGESTIONS, suggestWords } from "./suggest-words";
import { MIN_WORD_PREFIX_LENGTH, type WordSuggestion } from "./word-suggestion";

function total(suggestion: KeywordSuggestion): number {
  return suggestion.pageCount + suggestion.contributionCount;
}

// Les mots des deux sources réunis, les plus fréquents d'abord.
function mergeKeywordSuggestions(
  pages: readonly WordSuggestion[],
  contributions: readonly { word: string; contributionCount: number }[],
): KeywordSuggestion[] {
  const byWord = new Map<string, KeywordSuggestion>();
  for (const { word, pageCount } of pages) {
    byWord.set(word, { word, pageCount, contributionCount: 0 });
  }
  for (const { word, contributionCount } of contributions) {
    const pageCount = byWord.get(word)?.pageCount ?? 0;
    byWord.set(word, { word, pageCount, contributionCount });
  }
  return [...byWord.values()]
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
    source === "debate" ? [] : suggestWords(value, place),
    source === "notebooks" ? [] : suggestDebateWords(likePrefix(prefix), place),
  ]);
  return mergeKeywordSuggestions(pages, contributions);
}
