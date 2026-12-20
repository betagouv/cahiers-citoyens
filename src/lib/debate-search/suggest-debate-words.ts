import { type SQL, and, inArray, like, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { getSearchDatabase } from "@/db/client";
import {
  debateContributions,
  debateStemCounts,
  debateWordCounts,
} from "@/db/schema";
import type { PlaceCodes } from "@/lib/page-search/place-codes";
import type { DebateSource } from "@/lib/page-search/search-source";
import {
  type StemSuggestion,
  type StemSuggestionSources,
  suggestStems,
} from "@/lib/page-search/stem-suggestions";
import { MAX_WORD_SUGGESTIONS } from "@/lib/page-search/suggest-words";
import { debateFrom, debateIn } from "./debate-in";

// Le compte d'une ligne des vues pour une source : ses comptes rendus, ou ses
// contributions moins les comptes rendus pour les contributions en ligne.
function countIn(
  columns: { contributionCount: PgColumn; reportCount: PgColumn },
  source: DebateSource,
): SQL {
  return source === "reports"
    ? sql`${columns.reportCount}`
    : sql`(${columns.contributionCount} - ${columns.reportCount})`;
}

// France entière ou départements : comptes précalculés, index
// `(scope, search_word text_pattern_ops)` puis `(scope, stem)`.
function fromCounts(
  scopes: readonly string[],
  pattern: string,
  source: DebateSource,
): StemSuggestionSources {
  const db = getSearchDatabase();
  const wordCount = countIn(debateWordCounts, source);
  const stemCount = countIn(debateStemCounts, source);
  return {
    forms: sql`${db
      .select({
        stem: debateWordCounts.stem,
        word: debateWordCounts.word,
        n: sql`sum(${wordCount})`.as("n"),
      })
      .from(debateWordCounts)
      .where(
        and(
          inArray(debateWordCounts.scope, [...scopes]),
          like(debateWordCounts.searchWord, pattern),
          sql`${wordCount} > 0`,
        ),
      )
      .groupBy(debateWordCounts.stem, debateWordCounts.word)}`,
    counts: sql`${db
      .select({
        stem: debateStemCounts.stem,
        n: sql`sum(${stemCount})`.as("n"),
      })
      .from(debateStemCounts)
      .where(
        and(
          inArray(debateStemCounts.scope, [...scopes]),
          sql`${debateStemCounts.stem} in (select stem from best)`,
          sql`${stemCount} > 0`,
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
  source: DebateSource,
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
      .where(
        and(
          debateIn(place),
          debateFrom(source),
          sql`fold_accents(w.lexeme) like ${pattern}`,
        ),
      )
      .groupBy(sql`w.lexeme`)}`,
    counts: sql`${db
      .select({ stem: sql`s.lexeme`.as("stem"), n: sql`count(*)`.as("n") })
      .from(debateContributions)
      .crossJoinLateral(sql`unnest(${debateContributions.search}) as s`)
      .where(
        and(
          debateIn(place),
          debateFrom(source),
          sql`s.lexeme in (select stem from best)`,
        ),
      )
      .groupBy(sql`s.lexeme`)}`,
  };
}

// Mots des contributions en ligne ou des comptes rendus qui commencent par
// `pattern` (motif LIKE replié par `fold_accents`), un par racine, les plus
// fréquents d'abord.
export async function suggestDebateWords(
  pattern: string,
  place: PlaceCodes | undefined,
  source: DebateSource,
): Promise<StemSuggestion[]> {
  const sources =
    place?.kind === "municipality"
      ? fromContributions(place, pattern, source)
      : fromCounts(place?.codes ?? ["FR"], pattern, source);
  return suggestStems(sources, MAX_WORD_SUGGESTIONS);
}
