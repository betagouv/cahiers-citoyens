import { type SQL, and, asc, eq, sql } from "drizzle-orm";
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

// Une page de la liste de résultats, avec de quoi dire d'où elle vient.
export interface ListedPage extends ReaderPage {
  departmentName: string | null;
  departmentCode: string | null;
  municipalityName: string | null;
  inseeCode: string | null;
  // Le plus petit code postal de la commune ; vide pour une ancienne commune.
  postalCode: string | null;
  // Rang du cahier parmi les cahiers publiés de sa commune, par identifiant.
  notebookRank: number;
}

export interface ReaderFilter {
  // Vide : toute la France.
  place: PlaceCodes | undefined;
  keyword: string;
}

function readerCondition({ place, keyword }: ReaderFilter): SQL | undefined {
  return and(
    publishedIn(place),
    keyword === "" ? undefined : containsKeyword(keyword),
  );
}

// Commune par commune dans l'ordre alphabétique, puis cahier par cahier et
// page par page.
const READING_ORDER = [
  sql`${notebooks.municipalityName} asc nulls last`,
  asc(pages.notebookId),
  asc(pages.number),
];

// Les pages à partir du rang `offset` (à partir de 0), dans l'ordre de
// lecture : `limit` pages pour un écran de résultats.
export function findReaderPages(
  filter: ReaderFilter,
  offset: number,
  limit: number,
): Promise<ListedPage[]> {
  return getSearchDatabase()
    .select({
      notebookId: pages.notebookId,
      number: pages.number,
      width: pages.width,
      height: pages.height,
      text: pages.text,
      onlineVersion: notebooks.onlineVersion,
      departmentName: notebooks.departmentName,
      departmentCode: notebooks.departmentCode,
      municipalityName: notebooks.municipalityName,
      inseeCode: notebooks.inseeCode,
      postalCode: sql<
        string | null
      >`(select min(code) from municipalities, unnest(postal_codes) as code where insee_code = ${notebooks.inseeCode})`,
      notebookRank: sql<number>`(select count(*)::int from notebooks as other where other.insee_code = ${notebooks.inseeCode} and other.status = 'published' and other.id <= ${notebooks.id})`,
    })
    .from(pages)
    .innerJoin(notebooks, eq(notebooks.id, pages.notebookId))
    .where(readerCondition(filter))
    .orderBy(...READING_ORDER)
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
    .orderBy(...READING_ORDER);
}
