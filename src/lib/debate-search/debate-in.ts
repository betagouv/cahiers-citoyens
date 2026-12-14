import { type SQL, and, inArray, isNull, sql } from "drizzle-orm";
import { debateContributions } from "@/db/schema";
import { parseKeywordQuery } from "@/lib/page-search/keyword-query";
import { keywordTsQuery } from "@/lib/page-search/keyword-ts-query";
import type { PlaceCodes } from "@/lib/page-search/place-codes";

// Condition sur `debate_contributions` : contribution non masquée et, si un
// lieu est donné, dans ce lieu. Une contribution ne porte qu'un code postal :
// une commune trouve celles de ses codes postaux, qu'elle partage parfois avec
// ses voisines. Une ancienne commune prend ceux de sa commune actuelle.
export function debateIn(place: PlaceCodes | undefined): SQL | undefined {
  const visible = isNull(debateContributions.hiddenAt);
  if (place === undefined) return visible;
  switch (place.kind) {
    case "departments":
      return and(
        visible,
        inArray(debateContributions.departmentCode, place.codes),
      );
    case "municipality":
      return and(
        visible,
        sql`${debateContributions.postalCode} in (select unnest(postal_codes) from municipalities where insee_code = ${place.code} or insee_code = (select current_code from municipality_code_history where old_code = ${place.code}))`,
      );
  }
}

// Comme `containsKeyword` des pages : tous les termes du mot-clé, accents,
// casse et formes d'un mot confondus.
export function debateContainsKeyword(keyword: string): SQL {
  return sql`${debateContributions.search} @@ ${keywordTsQuery(parseKeywordQuery(keyword))}`;
}
