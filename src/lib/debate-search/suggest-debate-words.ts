import { and, inArray, like, sql } from "drizzle-orm";
import { getSearchDatabase } from "@/db/client";
import {
  debateContributions,
  debateStemCounts,
  debateWordCounts,
} from "@/db/schema";
import type { PlaceCodes } from "@/lib/page-search/place-codes";
import {
  type StemSuggestionSources,
  suggestStems,
} from "@/lib/page-search/stem-suggestions";
import { MAX_WORD_SUGGESTIONS } from "@/lib/page-search/suggest-words";
import { debateIn } from "./debate-in";

export interface DebateWordCount {
  word: string;
  stem: string;
  contributionCount: number;
}

// France entière ou départements : comptes précalculés, index
// `(scope, search_word text_pattern_ops)` puis `(scope, stem)`.
function fromCounts(
  scopes: readonly string[],
  pattern: string,
): StemSuggestionSources {
  const db = getSearchDatabase();
  return {
    forms: sql`${db
      .select({
        stem: debateWordCounts.stem,
        word: debateWordCounts.word,
        n: sql`sum(${debateWordCounts.contributionCount})`.as("n"),
      })
      .from(debateWordCounts)
      .where(
        and(
          inArray(debateWordCounts.scope, [...scopes]),
          like(debateWordCounts.searchWord, pattern),
        ),
      )
      .groupBy(debateWordCounts.stem, debateWordCounts.word)}`,
    counts: sql`${db
      .select({
        stem: debateStemCounts.stem,
        n: sql`sum(${debateStemCounts.contributionCount})`.as("n"),
      })
      .from(debateStemCounts)
      .where(
        and(
          inArray(debateStemCounts.scope, [...scopes]),
          sql`${debateStemCounts.stem} in (select stem from best)`,
        ),
      )
      .groupBy(debateStemCounts.stem)}`,
  };
}

// Une commune n'a que quelques centaines de contributions : lues directement,
// une fois pour les formes écrites, une fois pour les racines.
function fromContributions(
  place: PlaceCodes,
  pattern: string,
): StemSuggestionSources {
  const db = getSearchDatabase();
  return {
    forms: sql`${db
      .select({
        stem: sql`keyword_stem(w.lexeme)`.as("stem"),
        word: sql`w.lexeme`.as("word"),
        n: sql`count(*)`.as("n"),
      })
      .from(debateContributions)
      .crossJoinLateral(sql`unnest(${debateContributions.words}) as w`)
      .where(and(debateIn(place), sql`fold_accents(w.lexeme) like ${pattern}`))
      .groupBy(sql`w.lexeme`)}`,
    counts: sql`${db
      .select({ stem: sql`s.lexeme`.as("stem"), n: sql`count(*)`.as("n") })
      .from(debateContributions)
      .crossJoinLateral(sql`unnest(${debateContributions.search}) as s`)
      .where(and(debateIn(place), sql`s.lexeme in (select stem from best)`))
      .groupBy(sql`s.lexeme`)}`,
  };
}

// Mots des contributions qui commencent par `pattern` (motif LIKE replié par
// `fold_accents`), un par racine, les plus fréquents d'abord.
export async function suggestDebateWords(
  pattern: string,
  place: PlaceCodes | undefined,
): Promise<DebateWordCount[]> {
  const sources =
    place?.kind === "municipality"
      ? fromContributions(place, pattern)
      : fromCounts(place?.codes ?? ["FR"], pattern);
  const suggestions = await suggestStems(sources, MAX_WORD_SUGGESTIONS);
  return suggestions.map(({ word, stem, count }) => ({
    word,
    stem,
    contributionCount: count,
  }));
}
