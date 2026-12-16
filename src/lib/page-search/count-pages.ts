import { type SQL, and, eq, inArray, sql } from "drizzle-orm";
import { cache } from "react";
import { getSearchDatabase } from "@/db/client";
import { notebooks, pages, placePageCounts, stemPageCounts } from "@/db/schema";
import { type KeywordQuery, parseKeywordQuery } from "./keyword-query";
import { keywordTsQuery } from "./keyword-ts-query";
import type { PlaceCodes } from "./place-codes";
import { publishedIn } from "./published-in";

// Les pages qui contiennent tous les termes du mot-clé (`parseKeywordQuery`),
// accents, casse et formes d'un mot confondus : « retraite » trouve aussi
// « retraites » et « RETRAITÉ ».
export function containsKeyword(keyword: string): SQL {
  return matchesQuery(parseKeywordQuery(keyword));
}

function matchesQuery(query: KeywordQuery): SQL {
  return sql`${pages.search} @@ ${keywordTsQuery(query)}`;
}

function placeCodes(place: PlaceCodes): string[] {
  return place.kind === "municipality" ? [place.code] : [...place.codes];
}

async function countPlacePages(place: PlaceCodes): Promise<number> {
  const [row] = await getSearchDatabase()
    .select({
      pageCount: sql<number>`coalesce(sum(${placePageCounts.pageCount}), 0)::int`,
    })
    .from(placePageCounts)
    .where(inArray(placePageCounts.place, placeCodes(place)));
  return row.pageCount;
}

// Un seul mot réduit à une seule racine, en France ou dans des départements :
// le compte précalculé de la racine (index unique `(scope, stem)`), égal au
// compte en direct dès que `refresh_search_counts()` a suivi le dernier
// changement des pages. Sinon, plusieurs termes, une expression ou une
// commune : compte en direct, par l'index GIN de `pages.search` ou par les
// quelques pages de la commune.
function keywordCountQuery(
  place: PlaceCodes | undefined,
  query: KeywordQuery,
): SQL {
  const live = getSearchDatabase()
    .select({ pageCount: sql`count(*)` })
    .from(pages)
    .innerJoin(notebooks, eq(notebooks.id, pages.notebookId))
    .where(and(publishedIn(place), matchesQuery(query)));
  const term = query.terms.length === 1 ? query.terms[0] : undefined;
  if (place?.kind === "municipality" || term?.kind !== "word") {
    return sql`(${live})`;
  }
  const precomputed = getSearchDatabase()
    .select({ pageCount: sql`coalesce(sum(${stemPageCounts.pageCount}), 0)` })
    .from(stemPageCounts)
    .where(
      and(
        inArray(stemPageCounts.scope, place?.codes ?? ["FR"]),
        sql`${stemPageCounts.stem} = lexemes.stems[1]`,
      ),
    );
  return sql`(select case when cardinality(lexemes.stems) = 1 then (${precomputed}) else (${live}) end
    from (select array(select lexeme from unnest(to_tsvector('french_folded', ${term.text}))) as stems) as lexemes)`;
}

async function countMatchingPages(
  place: PlaceCodes | undefined,
  keyword: string,
): Promise<number> {
  if (keyword === "") {
    return place === undefined ? 0 : countPlacePages(place);
  }
  const query = parseKeywordQuery(keyword);
  const [row] = await getSearchDatabase().execute<{ page_count: number }>(
    sql`select (${keywordCountQuery(place, query)})::int as page_count`,
  );
  return row.page_count;
}

// Le nombre de pages publiées d'un lieu, d'un mot-clé, ou des deux. Le même
// filtre sert la liste des résultats (`listPages`). Mis en cache le temps
// d'une requête : les résultats et la mesure d'audience le lisent.
export const countPages = cache(countMatchingPages);
