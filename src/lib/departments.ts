import { formatNumber } from "./format";

// Un département qui a au moins un cahier publié, tel que la page d'accueil le
// reçoit du serveur (`listOnlineDepartments`) : de simples valeurs, pour
// descendre jusqu'à la carte, composant client.
export interface OnlineDepartment {
  code: string;
  name: string;
  notebookCount: number;
}

export const PUBLICATION_STATUSES = ["online", "upcoming", "missing"] as const;
export type PublicationStatus = (typeof PUBLICATION_STATUSES)[number];

export const PUBLICATION_STATUS_LABELS: Record<PublicationStatus, string> = {
  online: "Cahiers en ligne",
  upcoming: "Cahiers à venir",
  missing: "Pas de cahier dans le fonds numérisé",
};

// Départements dont le fonds numérisé ne contient aucun cahier : ils ne
// passeront jamais en ligne.
export const MISSING_DEPARTMENT_CODES: readonly string[] = ["2A"];

// Statut d'un département sans cahier publié.
function offlineStatus(code: string): Exclude<PublicationStatus, "online"> {
  return MISSING_DEPARTMENT_CODES.includes(code) ? "missing" : "upcoming";
}

// Les départements d'outre-mer ont un code à trois chiffres (971 à 976).
export function isOverseasDepartment(code: string): boolean {
  return code.length === 3;
}

export function notebookCountLabel(count: number): string {
  return count === 1 ? "1 cahier en ligne" : `${count} cahiers en ligne`;
}

export function debateCountLabel(count: number): string {
  return count === 1
    ? "1 contribution du Grand Débat"
    : `${formatNumber(count)} contributions du Grand Débat`;
}

// L'infobulle de la carte : « Doubs (25) · 3 cahiers en ligne », suivi des
// contributions du Grand Débat quand il y en a.
export function departmentTooltip(
  name: string,
  code: string,
  online: OnlineDepartment | undefined,
  debateCount = 0,
): string {
  const availability =
    online === undefined
      ? PUBLICATION_STATUS_LABELS[offlineStatus(code)]
      : notebookCountLabel(online.notebookCount);
  const debate = debateCount > 0 ? ` · ${debateCountLabel(debateCount)}` : "";
  return `${name} (${code}) · ${availability}${debate}`;
}
