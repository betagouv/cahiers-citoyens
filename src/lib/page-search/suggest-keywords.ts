import { suggestDebateWords } from "@/lib/debate-search/suggest-debate-words";
import { foldAccents } from "./fold-accents";
import type { KeywordSuggestion } from "./keyword-suggestion";
import { likePrefix } from "./like-prefix";
import type { PlaceCodes } from "./place-codes";
import { type SearchSource, includesPart } from "./search-source";
import type { StemSuggestion } from "./stem-suggestions";
import {
  MAX_WORD_SUGGESTIONS,
  type PageWordSuggestion,
  suggestWords,
} from "./suggest-words";
import { MIN_WORD_PREFIX_LENGTH } from "./word-suggestion";

function total(suggestion: KeywordSuggestion): number {
  return (
    suggestion.pageCount + suggestion.contributionCount + suggestion.reportCount
  );
}

// Les mots des trois parts réunis par racine, les plus fréquents d'abord.
// Une racine garde la forme écrite des pages, sinon celle des contributions,
// sinon celle des comptes rendus : ses comptes sont ceux que listera la
// recherche de cette forme.
function mergeKeywordSuggestions(
  pages: readonly PageWordSuggestion[],
  contributions: readonly StemSuggestion[],
  reports: readonly StemSuggestion[],
): KeywordSuggestion[] {
  const byStem = new Map<string, KeywordSuggestion>();
  function add(stem: string, word: string, counts: Partial<KeywordSuggestion>) {
    const known = byStem.get(stem) ?? {
      word,
      pageCount: 0,
      contributionCount: 0,
      reportCount: 0,
    };
    byStem.set(stem, { ...known, ...counts });
  }
  for (const { word, stem, pageCount } of pages) add(stem, word, { pageCount });
  for (const { word, stem, count } of contributions) {
    add(stem, word, { contributionCount: count });
  }
  for (const { word, stem, count } of reports) {
    add(stem, word, { reportCount: count });
  }
  return [...byStem.values()]
    .sort((a, b) => total(b) - total(a) || a.word.localeCompare(b.word))
    .slice(0, MAX_WORD_SUGGESTIONS);
}

// Les mots proposés au champ « Mot-clé » pour la source choisie : ceux des
// pages, des contributions en ligne, des comptes rendus, ou tous réunis.
export async function suggestKeywords(
  value: string,
  place: PlaceCodes | undefined,
  source: SearchSource,
): Promise<KeywordSuggestion[]> {
  const prefix = foldAccents(value.trim());
  if (prefix.length < MIN_WORD_PREFIX_LENGTH) return [];
  const pattern = likePrefix(prefix);
  const [pages, contributions, reports] = await Promise.all([
    includesPart(source, "notebooks") ? suggestWords(value, place) : [],
    includesPart(source, "contributions")
      ? suggestDebateWords(pattern, place, "contributions")
      : [],
    includesPart(source, "reports")
      ? suggestDebateWords(pattern, place, "reports")
      : [],
  ]);
  return mergeKeywordSuggestions(pages, contributions, reports);
}
