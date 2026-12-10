import { type SQL, and, eq, isNull, or, sql } from "drizzle-orm";
import { getDatabase } from "@/db/client";
import { notebooks, pages } from "@/db/schema";
import { notebookTitle } from "@/lib/notebook-place";
import type { ReaderPage } from "@/lib/page-search/reader-pages";
import { type Candidate, anyWordQuery } from "./retrieval";

export interface PassagePage extends ReaderPage {
  // « Charolles (71) : cahier citoyen », ou « Cahier <id> » sans commune.
  notebookLabel: string;
  // Les mots de la page qui ont la racine d'un mot de la question, comme les
  // compare la recherche plein texte. Vide pour une page trouvée par le sens
  // seul : les vecteurs comparent la phrase entière, sans mot à désigner.
  matchedWords: string[];
}

// Chaque mot de la page passé à `to_tsvector('french')` : il est retenu si sa
// racine est celle d'un mot de la question (« médecins » pour « médecin »).
// Les mots de moins de 3 lettres (« a », « y »), que le dictionnaire français
// de Postgres garde, n'expliqueraient rien.
function matchedWords(question: string): SQL<string[]> {
  return sql<string[]>`array(
    select distinct lower(m[1])
    from regexp_matches(${pages.text}, '([[:alnum:]]+)', 'g') as m
    where char_length(m[1]) >= 3
      and to_tsvector('french', m[1]) @@ ${anyWordQuery(question)}
    order by 1
  )`;
}

function pageKey(notebookId: string, number: number): string {
  return `${notebookId}#${number}`;
}

// Les pages citées par les passages, une fois chacune, dans l'ordre de
// pertinence des passages. Un passage sans page (cahier chargé avant les
// dépôts) n'a pas de page à montrer et ne sort pas.
export async function findPassagePages(
  question: string,
  passages: readonly Candidate[],
): Promise<PassagePage[]> {
  const keys = [
    ...new Set(
      passages.flatMap(({ notebookId, page }) =>
        page === null ? [] : [pageKey(notebookId, page)],
      ),
    ),
  ];
  if (keys.length === 0) return [];
  const cited = passages.flatMap(({ notebookId, page }) =>
    page === null
      ? []
      : [and(eq(pages.notebookId, notebookId), eq(pages.number, page))],
  );
  const rows = await getDatabase()
    .select({
      notebookId: pages.notebookId,
      number: pages.number,
      width: pages.width,
      height: pages.height,
      text: pages.text,
      onlineVersion: notebooks.onlineVersion,
      municipalityName: notebooks.municipalityName,
      departmentCode: notebooks.departmentCode,
      matchedWords: matchedWords(question),
    })
    .from(pages)
    .innerJoin(notebooks, eq(notebooks.id, pages.notebookId))
    .where(
      and(
        or(...cited),
        eq(notebooks.status, "published"),
        isNull(pages.hiddenAt),
      ),
    );
  const byKey = new Map(
    rows.map(({ municipalityName, departmentCode, ...page }) => [
      pageKey(page.notebookId, page.number),
      {
        ...page,
        notebookLabel: notebookTitle(page.notebookId, {
          municipalityName,
          departmentCode,
        }),
      },
    ]),
  );
  return keys.flatMap((key) => {
    const page = byKey.get(key);
    return page === undefined ? [] : [page];
  });
}
