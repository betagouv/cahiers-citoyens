import { sql } from "drizzle-orm";
import { getSearchDatabase } from "@/db/client";
import { debateWordCounts, wordPageCounts } from "@/db/schema";
import { foldAccents } from "@/lib/page-search/fold-accents";
import {
  highlightedWords,
  parseKeywordQuery,
} from "@/lib/page-search/keyword-query";
import { mayNameSomeone } from "./first-names";

// Envoyé à la place d'un mot-clé qui pourrait désigner quelqu'un. Les rapports
// Matomo le portent : ne pas le renommer.
export const UNSAFE_KEYWORD_LABEL = "(mot rare ou inconnu)";

const MAX_WORDS = 4;
// Pages et contributions de toute la France où un mot doit figurer pour être
// tenu pour courant. Réglé sur le corpus, chiffres dans
// docs/search-analytics.md : à 20, deux noms de famille courants sur trois
// passent ; à 200, un sur cinq, pour 3 sujets perdus sur 110.
export const MIN_WORD_COUNT = 200;

async function areCommonWords(words: readonly string[]): Promise<boolean> {
  const folded = [...new Set(words.map(foldAccents))];
  const list = sql.join(
    folded.map((word) => sql`${word}`),
    sql`, `,
  );
  const rows = await getSearchDatabase().execute<{ search_word: string }>(sql`
    select search_word from (
      select search_word, page_count as n from ${wordPageCounts}
      where scope = 'FR' and search_word in (${list})
      union all
      select search_word, contribution_count from ${debateWordCounts}
      where scope = 'FR' and search_word in (${list})
    ) counts
    group by search_word having sum(n) >= ${MIN_WORD_COUNT}`);
  return rows.length === folded.length;
}

// Le mot-clé tel que la mesure d'audience peut le recevoir : ses mots, en
// minuscules et sans les mots vides, si chacun est courant dans le corpus
// et qu'aucun prénom n'y accompagne un autre mot ;
// l'étiquette fixe sinon. Seuls des mots vérifiés sortent d'ici.
export async function safeKeyword(keyword: string): Promise<string> {
  const words = highlightedWords(parseKeywordQuery(keyword)).map((word) =>
    word.toLowerCase(),
  );
  if (
    words.length === 0 ||
    words.length > MAX_WORDS ||
    /[\p{N}@]/u.test(keyword) ||
    mayNameSomeone(words) ||
    !(await areCommonWords(words))
  ) {
    return UNSAFE_KEYWORD_LABEL;
  }
  return words.join(" ");
}
