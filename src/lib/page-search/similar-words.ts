import { sql } from "drizzle-orm";
import { getSearchDatabase } from "@/db/client";
import {
  debateStemCounts,
  debateWordCounts,
  stemPageCounts,
  wordPageCounts,
} from "@/db/schema";

// Part des trigrammes communs au-dessus de laquelle deux mots sont proches.
const MIN_SIMILARITY = 0.5;

// Un mot des pages ou des contributions qui ressemble à un mot saisi, d'une
// autre racine que lui. Les mots saisis et `searchWord` sont repliés par
// `foldAccents`, `word` garde ses accents.
export interface SimilarWord {
  typed: string;
  // Résultats, dans toute la France, de la racine du mot saisi.
  typedCount: number;
  word: string;
  searchWord: string;
  stem: string;
  // Pages et contributions qui contiennent `word`.
  count: number;
}

// Les mots proches de chaque mot saisi, par les index de trigrammes de la
// migration `0018_word-similarity-indexes.sql`. Seul l'opérateur `%` les
// utilise, au seuil du réglage `pg_trgm.similarity_threshold` : `set local`
// le limite à la transaction, la connexion retourne intacte dans le pool.
// 'FR' est écrit dans la requête et non passé en paramètre : Postgres doit y
// reconnaître la condition de ces index partiels.
export function findSimilarWords(
  typedWords: readonly string[],
): Promise<SimilarWord[]> {
  return getSearchDatabase().transaction(async (tx) => {
    await tx.execute(
      sql`set local pg_trgm.similarity_threshold = ${sql.raw(String(MIN_SIMILARITY))}`,
    );
    const rows = await tx.execute<Pick<SimilarWord, keyof SimilarWord>>(sql`
      with typed as (
        select typed.word, keyword_stem(typed.word) as stem
        from unnest(array[${sql.join(
          typedWords.map((word) => sql`${word}`),
          sql`, `,
        )}]::text[]) as typed(word)
      ),
      typed_counts as (
        select typed.word, typed.stem,
          coalesce((select page_count from ${stemPageCounts} where scope = 'FR' and stem = typed.stem), 0)
          + coalesce((select contribution_count from ${debateStemCounts} where scope = 'FR' and stem = typed.stem), 0) as n
        from typed
      )
      select typed.word as "typed", typed.n as "typedCount", near.word,
        near.search_word as "searchWord", near.stem, sum(near.n)::int as count
      from typed_counts typed
      cross join lateral (
        select word, search_word, stem, page_count as n
        from ${wordPageCounts}
        where scope = 'FR' and search_word % typed.word
        union all
        select word, search_word, stem, contribution_count
        from ${debateWordCounts}
        where scope = 'FR' and search_word % typed.word
      ) near
      where near.stem <> typed.stem
      group by typed.word, typed.n, near.word, near.search_word, near.stem`);
    return [...rows];
  });
}
