import { type SQL, sql } from "drizzle-orm";
import type { KeywordQuery, KeywordTerm } from "./keyword-query";

function termQuery(term: KeywordTerm): SQL {
  switch (term.kind) {
    case "word":
      return sql`plainto_tsquery('french_folded', ${term.text})`;
    case "phrase":
      return sql`phraseto_tsquery('french_folded', ${term.text})`;
  }
}

// La requête plein texte d'un mot-clé, à confronter à une colonne
// `french_folded` (`pages.search`, `debate_contributions.search`) : tous les
// termes à la fois. Sans terme, une requête vide, qui ne trouve rien.
export function keywordTsQuery({ terms }: KeywordQuery): SQL {
  if (terms.length === 0) return sql`''::tsquery`;
  return sql`(${sql.join(terms.map(termQuery), sql` && `)})`;
}
