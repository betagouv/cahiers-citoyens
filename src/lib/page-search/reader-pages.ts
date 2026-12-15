import { type SQL, and, asc, eq } from "drizzle-orm";
import { getSearchDatabase } from "@/db/client";
import { notebooks, pages } from "@/db/schema";
import { containsKeyword } from "./count-pages";
import type { PlaceCodes } from "./place-codes";
import { publishedIn } from "./published-in";

export interface ReaderPage {
  notebookId: string;
  number: number;
  width: number;
  height: number;
  text: string;
  // Vide pour un cahier chargé avant les dépôts : pas d'image en ligne.
  onlineVersion: number | null;
}

export interface ReaderFilter {
  place: PlaceCodes;
  keyword: string;
  // Vide : tous les cahiers du lieu.
  notebookId: string;
}

function readerCondition({
  place,
  keyword,
  notebookId,
}: ReaderFilter): SQL | undefined {
  return and(
    publishedIn(place),
    keyword === "" ? undefined : containsKeyword(keyword),
    notebookId === "" ? undefined : eq(pages.notebookId, notebookId),
  );
}

// Les pages à partir du rang `offset` (à partir de 0), cahier par cahier puis
// dans l'ordre des pages : `limit` pages par écran de résultats.
export function findReaderPages(
  filter: ReaderFilter,
  offset: number,
  limit: number,
): Promise<ReaderPage[]> {
  return getSearchDatabase()
    .select({
      notebookId: pages.notebookId,
      number: pages.number,
      width: pages.width,
      height: pages.height,
      text: pages.text,
      onlineVersion: notebooks.onlineVersion,
    })
    .from(pages)
    .innerJoin(notebooks, eq(notebooks.id, pages.notebookId))
    .where(readerCondition(filter))
    .orderBy(asc(pages.notebookId), asc(pages.number))
    .limit(limit)
    .offset(offset);
}

export interface ExportedPage {
  notebookId: string;
  number: number;
  text: string;
}

// Toutes les pages du filtre, dans le même ordre, pour l'export en texte.
export function listReaderPages(filter: ReaderFilter): Promise<ExportedPage[]> {
  return getSearchDatabase()
    .select({
      notebookId: pages.notebookId,
      number: pages.number,
      text: pages.text,
    })
    .from(pages)
    .innerJoin(notebooks, eq(notebooks.id, pages.notebookId))
    .where(readerCondition(filter))
    .orderBy(asc(pages.notebookId), asc(pages.number));
}
