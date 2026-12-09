import { asc, eq, sql } from "drizzle-orm";
import { cache } from "react";
import { getDatabase } from "@/db/client";
import { notebooks, pages } from "@/db/schema";
import { containsKeyword } from "./count-pages";
import type { PlaceCodes } from "./place-codes";
import { publishedIn } from "./published-in";

export interface MunicipalityNotebook {
  id: string;
  // « Cahier 1 », « Cahier 2 » : le rang du cahier dans la commune, par
  // identifiant, le même avec ou sans mot-clé.
  label: string;
  // Ses pages qui contiennent le mot-clé ; toutes ses pages sans mot-clé.
  pageCount: number;
  departmentName: string | null;
  departmentCode: string | null;
}

async function listNotebooks(
  place: PlaceCodes,
  keyword: string,
): Promise<MunicipalityNotebook[]> {
  const pageCount =
    keyword === ""
      ? sql<number>`count(*)::int`
      : sql<number>`(count(*) filter (where ${containsKeyword(keyword)}))::int`;
  const rows = await getDatabase()
    .select({
      id: notebooks.id,
      pageCount,
      departmentName: notebooks.departmentName,
      departmentCode: notebooks.departmentCode,
    })
    .from(notebooks)
    .innerJoin(pages, eq(pages.notebookId, notebooks.id))
    .where(publishedIn(place))
    .groupBy(notebooks.id)
    .orderBy(asc(notebooks.id));
  return rows.map((row, index) => ({ ...row, label: `Cahier ${index + 1}` }));
}

// Les cahiers publiés d'une commune qui ont des pages. Mis en cache le temps
// d'une requête : le fil d'Ariane et les résultats le lisent tous deux.
export const listMunicipalityNotebooks = cache(listNotebooks);

// Le cahier demandé par `?notebook=`, s'il est bien de la commune ; vide
// sinon : un identifiant inconnu ramène à tous les cahiers.
export function selectedNotebookId(
  list: readonly MunicipalityNotebook[],
  requested: string,
): string {
  return list.some((notebook) => notebook.id === requested) ? requested : "";
}
