import { and, desc, inArray, like, sql } from "drizzle-orm";
import { getDatabase } from "@/db/client";
import { debateContributions, debateWordCounts } from "@/db/schema";
import type { PlaceCodes } from "@/lib/page-search/place-codes";
import { MAX_WORD_SUGGESTIONS } from "@/lib/page-search/suggest-words";
import { debateIn } from "./debate-in";

export interface DebateWordCount {
  word: string;
  contributionCount: number;
}

// France entière ou départements : comptes précalculés, index
// `(scope, search_word text_pattern_ops)`.
function fromCounts(scopes: readonly string[], pattern: string) {
  const contributionCount = sql<number>`sum(${debateWordCounts.contributionCount})::int`;
  return getDatabase()
    .select({ word: debateWordCounts.word, contributionCount })
    .from(debateWordCounts)
    .where(
      and(
        inArray(debateWordCounts.scope, [...scopes]),
        like(debateWordCounts.searchWord, pattern),
      ),
    )
    .groupBy(debateWordCounts.word)
    .orderBy(desc(contributionCount), debateWordCounts.word)
    .limit(MAX_WORD_SUGGESTIONS);
}

// Une commune n'a que quelques centaines de contributions : lues directement.
function fromContributions(place: PlaceCodes, pattern: string) {
  const word = sql<string>`w.lexeme`;
  const contributionCount = sql<number>`count(*)::int`;
  return getDatabase()
    .select({ word, contributionCount })
    .from(debateContributions)
    .crossJoinLateral(sql`unnest(${debateContributions.words}) as w`)
    .where(and(debateIn(place), sql`fold_accents(w.lexeme) like ${pattern}`))
    .groupBy(word)
    .orderBy(desc(contributionCount), word)
    .limit(MAX_WORD_SUGGESTIONS);
}

// Mots des contributions qui commencent par `pattern` (motif LIKE replié par
// `fold_accents`), les plus fréquents d'abord.
export async function suggestDebateWords(
  pattern: string,
  place: PlaceCodes | undefined,
): Promise<DebateWordCount[]> {
  if (place?.kind === "municipality") return fromContributions(place, pattern);
  return fromCounts(place?.codes ?? ["FR"], pattern);
}
