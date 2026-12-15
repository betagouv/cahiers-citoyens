import { asc, eq, sql } from "drizzle-orm";
import { cache } from "react";
import { getSearchDatabase } from "@/db/client";
import { notebooks, pages } from "@/db/schema";
import { containsKeyword } from "./count-pages";
import type { PlaceCodes } from "./place-codes";
import { publishedIn } from "./published-in";

export interface PlaceNotebook {
  id: string;
  // « Cahier 1 », « Cahier 2 » : le rang du cahier dans sa commune, par
  // identifiant, le même avec ou sans mot-clé. Dans un département, le nom de
  // la commune le précède : « Pontarlier, cahier 2 ».
  label: string;
  // Ses pages qui contiennent le mot-clé ; toutes ses pages sans mot-clé.
  pageCount: number;
  departmentName: string | null;
  departmentCode: string | null;
}

interface NotebookRow {
  id: string;
  pageCount: number;
  departmentName: string | null;
  departmentCode: string | null;
  municipalityName: string | null;
  inseeCode: string | null;
}

// Numérote les cahiers commune par commune. Une commune cherchée seule compte
// aussi les cahiers des communes fusionnées en elle : une seule numérotation.
export function labelNotebooks(
  place: PlaceCodes,
  rows: readonly NotebookRow[],
): PlaceNotebook[] {
  const ranks = new Map<string, number>();
  return rows.map(({ municipalityName, inseeCode, ...row }) => {
    const municipality = place.kind === "municipality" ? "" : (inseeCode ?? "");
    const rank = (ranks.get(municipality) ?? 0) + 1;
    ranks.set(municipality, rank);
    const label =
      place.kind === "municipality" || municipalityName === null
        ? `Cahier ${rank}`
        : `${municipalityName}, cahier ${rank}`;
    return { ...row, label };
  });
}

async function listNotebooks(
  place: PlaceCodes,
  keyword: string,
): Promise<PlaceNotebook[]> {
  const pageCount =
    keyword === ""
      ? sql<number>`count(*)::int`
      : sql<number>`(count(*) filter (where ${containsKeyword(keyword)}))::int`;
  const rows = await getSearchDatabase()
    .select({
      id: notebooks.id,
      pageCount,
      departmentName: notebooks.departmentName,
      departmentCode: notebooks.departmentCode,
      municipalityName: notebooks.municipalityName,
      inseeCode: notebooks.inseeCode,
    })
    .from(notebooks)
    .innerJoin(pages, eq(pages.notebookId, notebooks.id))
    .where(publishedIn(place))
    .groupBy(notebooks.id)
    .orderBy(asc(notebooks.id));
  return labelNotebooks(place, rows);
}

// Les cahiers publiés d'une commune ou d'un département qui ont des pages.
// Mis en cache le temps d'une requête : le fil d'Ariane et les résultats le
// lisent tous deux.
export const listPlaceNotebooks = cache(listNotebooks);

// Le cahier demandé par `?notebook=`, s'il est bien du lieu ; vide sinon : un
// identifiant inconnu ramène à tous les cahiers.
export function selectedNotebookId(
  list: readonly PlaceNotebook[],
  requested: string,
): string {
  return list.some((notebook) => notebook.id === requested) ? requested : "";
}
