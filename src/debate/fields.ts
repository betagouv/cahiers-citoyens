import type { AuthorType } from "./contribution";

// Lecture des champs de l'export. Une valeur inattendue arrête l'import avec
// la colonne en cause plutôt que d'écrire une donnée fausse.

export function optionalText(raw: string): string | null {
  const text = raw.trim();
  return text === "" ? null : text;
}

export function optionalTimestamp(raw: string, column: string): string | null {
  if (raw === "") return null;
  if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(raw)) {
    throw new Error(`${column} : horodatage illisible « ${raw} »`);
  }
  return raw;
}

export function requiredTimestamp(raw: string, column: string): string {
  const timestamp = optionalTimestamp(raw, column);
  if (timestamp === null) throw new Error(`${column} : horodatage absent`);
  return timestamp;
}

const AUTHOR_TYPE_LABELS: Record<string, AuthorType> = {
  "Citoyen / Citoyenne": "citizen",
  "Élu / élue et Institution": "elected_official_or_institution",
  "Organisation à but non lucratif": "non_profit_organization",
  "Organisation à but lucratif": "for_profit_organization",
};

export function authorType(raw: string): AuthorType | null {
  if (raw === "") return null;
  const type = AUTHOR_TYPE_LABELS[raw];
  if (type === undefined) throw new Error(`authorType inconnu : « ${raw} »`);
  return type;
}

export function columnIndex(header: readonly string[], name: string): number {
  const index = header.indexOf(name);
  if (index === -1) throw new Error(`colonne absente : « ${name} »`);
  return index;
}
