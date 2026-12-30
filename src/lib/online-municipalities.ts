import { and, count, eq, isNotNull } from "drizzle-orm";
import { cacheLife } from "next/cache";
import { getDatabase } from "../db/client";
import { departments, notebooks } from "../db/schema";

// Une commune dont au moins un cahier est publié. `inseeCode` est le code
// livré (2019) : `/search?place=` le reconnaît, ancienne commune comprise.
export interface OnlineMunicipality {
  inseeCode: string;
  name: string;
  departmentCode: string;
  departmentName: string;
  notebookCount: number;
}

export const MUNICIPALITIES_PAGE_SIZE = 10;

const collator = new Intl.Collator("fr");

// Par code de département, puis par nom de commune dans l'ordre du français.
function compareMunicipalities(
  a: OnlineMunicipality,
  b: OnlineMunicipality,
): number {
  return (
    collator.compare(a.departmentCode, b.departmentCode) ||
    collator.compare(a.name, b.name) ||
    collator.compare(a.inseeCode, b.inseeCode)
  );
}

// Toutes les communes en ligne : quelques centaines de lignes, lues d'un bloc
// pour le tableau paginé comme pour le CSV. Même cache que la carte.
export async function listOnlineMunicipalities(): Promise<
  OnlineMunicipality[]
> {
  "use cache";
  cacheLife("minutes");
  const rows = await getDatabase()
    .select({
      inseeCode: notebooks.inseeCode,
      name: notebooks.municipalityName,
      departmentCode: departments.code,
      departmentName: departments.name,
      notebookCount: count(notebooks.id),
    })
    .from(notebooks)
    .innerJoin(departments, eq(departments.code, notebooks.departmentCode))
    .where(
      and(
        eq(notebooks.status, "published"),
        isNotNull(notebooks.inseeCode),
        isNotNull(notebooks.municipalityName),
      ),
    )
    .groupBy(
      notebooks.inseeCode,
      notebooks.municipalityName,
      departments.code,
      departments.name,
    );
  return rows
    .flatMap(({ inseeCode, name, ...row }) =>
      inseeCode === null || name === null ? [] : [{ ...row, inseeCode, name }],
    )
    .toSorted(compareMunicipalities);
}

export interface MunicipalitiesPage {
  rows: OnlineMunicipality[];
  page: number;
  pageCount: number;
}

// Une page au-delà de la dernière ramène à la dernière.
export function municipalitiesPage(
  all: readonly OnlineMunicipality[],
  requested: number,
): MunicipalitiesPage {
  const pageCount = Math.max(
    1,
    Math.ceil(all.length / MUNICIPALITIES_PAGE_SIZE),
  );
  const page = Math.min(Math.max(1, requested), pageCount);
  const start = (page - 1) * MUNICIPALITIES_PAGE_SIZE;
  return {
    rows: all.slice(start, start + MUNICIPALITIES_PAGE_SIZE),
    page,
    pageCount,
  };
}

const CSV_HEADER = [
  "Commune",
  "Code INSEE",
  "Département",
  "Code département",
  "Cahiers en ligne",
];

function csvField(value: string | number): string {
  const text = String(value);
  return /[";\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

// Séparateur `;` et BOM : le fichier s'ouvre tel quel dans un tableur réglé
// en français.
export function municipalitiesCsv(all: readonly OnlineMunicipality[]): string {
  const lines = [
    CSV_HEADER,
    ...all.map((municipality) => [
      municipality.name,
      municipality.inseeCode,
      municipality.departmentName,
      municipality.departmentCode,
      municipality.notebookCount,
    ]),
  ].map((fields) => fields.map(csvField).join(";"));
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
