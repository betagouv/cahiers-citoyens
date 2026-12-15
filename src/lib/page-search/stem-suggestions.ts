import { type SQL, sql } from "drizzle-orm";
import { getSearchDatabase } from "@/db/client";

// Une proposition du champ « Mot-clé » regroupée par racine : la forme écrite
// la plus fréquente, et le nombre de résultats de la racine.
export interface StemSuggestion {
  word: string;
  stem: string;
  count: number;
}

export interface StemSuggestionSources {
  // Colonnes `stem`, `word`, `n` : chaque forme écrite qui commence par la
  // saisie, sa racine (NULL pour un mot vide) et sa fréquence.
  forms: SQL;
  // Colonnes `stem`, `n` : le nombre de résultats des racines de la CTE
  // `best`, celles des formes retenues.
  counts: SQL;
}

// Les racines des mots qui commencent par la saisie, les plus fréquentes
// d'abord, chacune sous sa forme écrite la plus fréquente. Le compte est
// celui de la racine : exactement ce que listera la recherche de ce mot.
export async function suggestStems(
  { forms, counts }: StemSuggestionSources,
  limit: number,
): Promise<StemSuggestion[]> {
  const rows = await getSearchDatabase().execute<{
    word: string;
    stem: string;
    count: number;
  }>(sql`
    with forms as (${forms}),
    best as (
      select distinct on (stem) stem, word
      from forms
      where stem is not null
      order by stem, n desc, word
    ),
    counts as (${counts})
    select best.word, best.stem, counts.n::int as count
    from best
    join counts on counts.stem = best.stem
    order by count desc, best.word
    limit ${limit}`);
  return [...rows];
}
