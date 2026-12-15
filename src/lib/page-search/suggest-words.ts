import { and, eq, inArray, like, sql } from "drizzle-orm";
import { getSearchDatabase } from "@/db/client";
import { notebooks, pages, stemPageCounts, wordPageCounts } from "@/db/schema";
import { foldAccents } from "./fold-accents";
import { likePrefix } from "./like-prefix";
import type { PlaceCodes } from "./place-codes";
import { publishedIn } from "./published-in";
import { type StemSuggestionSources, suggestStems } from "./stem-suggestions";
import { MIN_WORD_PREFIX_LENGTH, type WordSuggestion } from "./word-suggestion";

export const MAX_WORD_SUGGESTIONS = 8;

// Une proposition, avec la racine qui la réunit aux mots des contributions.
export interface PageWordSuggestion extends WordSuggestion {
  stem: string;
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
        stem: wordPageCounts.stem,
        word: wordPageCounts.word,
        n: sql`sum(${wordPageCounts.pageCount})`.as("n"),
      })
      .from(wordPageCounts)
      .where(
        and(
          inArray(wordPageCounts.scope, [...scopes]),
          like(wordPageCounts.searchWord, pattern),
        ),
      )
      .groupBy(wordPageCounts.stem, wordPageCounts.word)}`,
    counts: sql`${db
      .select({
        stem: stemPageCounts.stem,
        n: sql`sum(${stemPageCounts.pageCount})`.as("n"),
      })
      .from(stemPageCounts)
      .where(
        and(
          inArray(stemPageCounts.scope, [...scopes]),
          sql`${stemPageCounts.stem} in (select stem from best)`,
        ),
      )
      .groupBy(stemPageCounts.stem)}`,
  };
}

// Une commune n'a que quelques cahiers : ses pages sont lues directement
// (index de `notebooks.insee_code`, puis clé primaire de `pages`), une fois
// pour les formes écrites, une fois pour les racines.
function fromPages(place: PlaceCodes, pattern: string): StemSuggestionSources {
  const db = getSearchDatabase();
  return {
    forms: sql`${db
      .select({
        stem: sql`keyword_stem(w.lexeme)`.as("stem"),
        word: sql`w.lexeme`.as("word"),
        n: sql`count(*)`.as("n"),
      })
      .from(pages)
      .innerJoin(notebooks, eq(notebooks.id, pages.notebookId))
      .crossJoinLateral(sql`unnest(${pages.words}) as w`)
      .where(
        and(publishedIn(place), sql`fold_accents(w.lexeme) like ${pattern}`),
      )
      .groupBy(sql`w.lexeme`)}`,
    counts: sql`${db
      .select({ stem: sql`s.lexeme`.as("stem"), n: sql`count(*)`.as("n") })
      .from(pages)
      .innerJoin(notebooks, eq(notebooks.id, pages.notebookId))
      .crossJoinLateral(sql`unnest(${pages.search}) as s`)
      .where(and(publishedIn(place), sql`s.lexeme in (select stem from best)`))
      .groupBy(sql`s.lexeme`)}`,
  };
}

// Mots des pages publiées qui commencent par la saisie, sans tenir compte des
// accents ni des majuscules (« retr » trouve « retraite » et « rétrocession »),
// un par racine (« retraite » pour « retraites » et « retraité »), les plus
// fréquents d'abord.
export async function suggestWords(
  value: string,
  place: PlaceCodes | undefined,
): Promise<PageWordSuggestion[]> {
  const prefix = foldAccents(value.trim());
  if (prefix.length < MIN_WORD_PREFIX_LENGTH) return [];
  const pattern = likePrefix(prefix);
  const sources =
    place?.kind === "municipality"
      ? fromPages(place, pattern)
      : fromCounts(place?.codes ?? ["FR"], pattern);
  const suggestions = await suggestStems(sources, MAX_WORD_SUGGESTIONS);
  return suggestions.map(({ word, stem, count }) => ({
    word,
    stem,
    pageCount: count,
  }));
}
