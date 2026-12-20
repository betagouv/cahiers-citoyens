import { asc, eq } from "drizzle-orm";
import { getSearchDatabase } from "@/db/client";
import { notebooks, pages } from "@/db/schema";
import type { PlaceCodes } from "./place-codes";
import { publishedIn } from "./published-in";

export interface PlaceNotebook {
  id: string;
  // « Cahier 1 », « Cahier 2 » : le rang du cahier dans sa commune, par
  // identifiant, le même avec ou sans mot-clé. Dans un département, le nom de
  // la commune le précède : « Pontarlier, cahier 2 ».
  label: string;
}

interface NotebookRow {
  id: string;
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
  return rows.map(({ id, municipalityName, inseeCode }) => {
    const municipality = place.kind === "municipality" ? "" : (inseeCode ?? "");
    const rank = (ranks.get(municipality) ?? 0) + 1;
    ranks.set(municipality, rank);
    const label =
      place.kind === "municipality" || municipalityName === null
        ? `Cahier ${rank}`
        : `${municipalityName}, cahier ${rank}`;
    return { id, label };
  });
}

// Les cahiers publiés d'une commune ou d'un département qui ont des pages,
// numérotés pour l'export de leurs pages.
export async function listPlaceNotebooks(
  place: PlaceCodes,
): Promise<PlaceNotebook[]> {
  const rows = await getSearchDatabase()
    .select({
      id: notebooks.id,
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
