import { and, eq, sql } from "drizzle-orm";
import { cache } from "react";
import { getSearchDatabase } from "@/db/client";
import { debateWordCounts, wordPageCounts } from "@/db/schema";
import { highlightedWords, parseKeywordQuery } from "./keyword-query";

const WORD = /[\p{L}\p{N}]+/gu;

async function findMatchingWords(
  keyword: string,
): Promise<ReadonlySet<string>> {
  const words = highlightedWords(parseKeywordQuery(keyword));
  if (words.length === 0) return new Set();
  const typed = words.flatMap((word) =>
    Array.from(word.toLowerCase().matchAll(WORD), ([part]) => part),
  );
  const stems = sql`array(select lexeme from unnest(to_tsvector('french_folded', ${words.join(" ")})))`;
  const db = getSearchDatabase();
  const rows = await db
    .select({ word: wordPageCounts.word })
    .from(wordPageCounts)
    .where(
      and(
        eq(wordPageCounts.scope, "FR"),
        sql`${wordPageCounts.stem} = any(${stems})`,
      ),
    )
    .union(
      db
        .select({ word: debateWordCounts.word })
        .from(debateWordCounts)
        .where(
          and(
            eq(debateWordCounts.scope, "FR"),
            sql`${debateWordCounts.stem} = any(${stems})`,
          ),
        ),
    );
  return new Set([...typed, ...rows.map(({ word }) => word.toLowerCase())]);
}

// Les mots à surligner pour un mot-clé, en minuscules : les formes écrites
// des pages et des contributions dont la racine est celle d'un mot du
// mot-clé (« âgée » donne « âgées », « âgé », « age »…), lues dans
// `word_page_counts` et `debate_word_counts`, plus les mots tels que saisis.
// Mis en cache le temps d'une requête : chaque carte de résultat le lit.
export const matchingWords = cache(findMatchingWords);
