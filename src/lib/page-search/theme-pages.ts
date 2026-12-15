import { type SQL, and, asc, desc, eq, sql } from "drizzle-orm";
import { getSearchDatabase } from "@/db/client";
import { notebooks, pages } from "@/db/schema";
import type { Theme } from "@/lib/search/theme";
import { HIGHLIGHT_END, HIGHLIGHT_START } from "./highlight-markers";
import { type PageHit, RESULTS_PAGE_SIZE } from "./list-pages";
import { publishedIn } from "./published-in";

const HEADLINE_OPTIONS = `StartSel=${HIGHLIGHT_START}, StopSel=${HIGHLIGHT_END}, MaxWords=30, MinWords=12, MaxFragments=2, FragmentDelimiter=" … "`;

export interface ThemePages {
  total: number;
  hits: PageHit[];
}

// Un mot ou l'autre, tels qu'écrits, comme `pages.words` : Albert donne déjà
// pluriels et féminins, et les racines françaises confondraient
// « traitement » et « traités de libre-échange ».
function anyOf(words: readonly string[]): SQL {
  return sql.join(
    words.map((word) => sql`plainto_tsquery('simple', ${word})`),
    sql` || `,
  );
}

// Un mot exclu écarte aussi les mots qui commencent par lui : « gendarme »
// écarte « gendarmeries », qu'Albert peut oublier. Exclure trop vaut mieux
// que laisser passer ce que la demande refuse.
function anyPrefixOf(words: readonly string[]): SQL {
  return sql.join(
    words.map(
      (word) =>
        sql`regexp_replace(plainto_tsquery('simple', ${word})::text, '''( |$)', ''':*\\1', 'g')::tsquery`,
    ),
    sql` || `,
  );
}

// Les pages dont `vector` contient un mot cherché et aucun mot exclu.
export function matchesTheme(vector: SQL, theme: Theme): SQL {
  const included = sql`${vector} @@ (${anyOf(theme.include)})`;
  if (theme.exclude.length === 0) return included;
  return sql`${included} and not (${vector} @@ (${anyPrefixOf(theme.exclude)}))`;
}

// Toutes les pages publiées qui parlent du thème, les plus denses en mots
// cherchés d'abord, 20 par page de résultats.
export async function findThemePages(
  theme: Theme,
  pageIndex: number,
): Promise<ThemePages> {
  if (theme.include.length === 0) return { total: 0, hits: [] };
  const include = anyOf(theme.include);
  const where = and(
    publishedIn(undefined),
    matchesTheme(sql`${pages.words}`, theme),
  );
  const db = getSearchDatabase();
  const [[{ total }], hits] = await Promise.all([
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(pages)
      .innerJoin(notebooks, eq(notebooks.id, pages.notebookId))
      .where(where),
    db
      .select({
        notebookId: pages.notebookId,
        number: pages.number,
        municipalityName: notebooks.municipalityName,
        departmentCode: notebooks.departmentCode,
        excerpt: sql<string>`ts_headline('simple', ${pages.text}, ${include}, ${HEADLINE_OPTIONS})`,
      })
      .from(pages)
      .innerJoin(notebooks, eq(notebooks.id, pages.notebookId))
      .where(where)
      .orderBy(
        desc(sql`ts_rank(${pages.words}, ${include})`),
        asc(pages.notebookId),
        asc(pages.number),
      )
      .limit(RESULTS_PAGE_SIZE)
      .offset((pageIndex - 1) * RESULTS_PAGE_SIZE),
  ]);
  return { total, hits };
}
