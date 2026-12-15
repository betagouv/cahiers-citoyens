import { type SQL, and, inArray, isNull, sql } from "drizzle-orm";
import {
  debateContributions,
  debateForms,
  debateMeetingReports,
} from "@/db/schema";
import { parseKeywordQuery } from "@/lib/page-search/keyword-query";
import { keywordTsQuery } from "@/lib/page-search/keyword-ts-query";
import type { PlaceCodes } from "@/lib/page-search/place-codes";
import type { DebateFilters } from "./debate-filters";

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

// Les sous-filtres. Un compte rendu n'a pas de thème de formulaire : il répond
// à chacun des thèmes qu'il liste, et à aucun s'il n'en liste pas.
export function matchesDebateFilters({
  theme,
  format,
}: DebateFilters): SQL | undefined {
  return and(
    theme &&
      sql`(${debateContributions.formId} in (select id from ${debateForms} where theme = ${theme}) or exists (select 1 from ${debateMeetingReports} where contribution_id = ${debateContributions.id} and ${theme} = any(themes)))`,
    format &&
      sql`${debateContributions.formId} in (select id from ${debateForms} where kind = ${format})`,
  );
}

// Comme `containsKeyword` des pages : tous les termes du mot-clé, accents,
// casse et formes d'un mot confondus.
export function debateContainsKeyword(keyword: string): SQL {
  return sql`${debateContributions.search} @@ ${keywordTsQuery(parseKeywordQuery(keyword))}`;
}
