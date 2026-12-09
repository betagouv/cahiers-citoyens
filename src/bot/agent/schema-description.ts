import { is } from "drizzle-orm";
import {
  PgColumn,
  PgTable,
  getMaterializedViewConfig,
  getTableConfig,
} from "drizzle-orm/pg-core";
import * as schema from "../../db/schema";

// Une phrase par table qui compte pour les questions des modérateurs. Le test
// vérifie que chaque clé nomme une table du schéma.
export const TABLE_NOTES: Record<string, string> = {
  notebooks:
    "Un cahier citoyen par ligne. status vaut 'published' (en ligne) ou 'withdrawn' (retiré). municipality_name, insee_code (code INSEE de 2019), department_code et department_name situent la commune.",
  pages:
    "Pages de la version en ligne de chaque cahier, clé (notebook_id, number). hidden_at non nul : page masquée par les modérateurs, absente du site. text est long : ne jamais le sélectionner en entier, préférer count(*), ILIKE ou left(text, 200). search et words sont des tsvector, à ne pas sélectionner.",
  notebook_versions:
    "Historique en ajout seul : une ligne par version publiée d'un cahier (page_count, delivery_id, created_at). notebooks.online_version donne la version en ligne.",
  deliveries:
    "Dépôts (archives ZIP) reçus de Condorcet, avec leur statut et la date de chaque étape.",
  lines:
    "Lignes transcrites d'une page, dans l'ordre (position). text peut être long.",
  chunks:
    "Passages indexés pour la recherche. embedding est un vecteur : ne jamais le sélectionner.",
  departments: "Départements : code, nom, code de région.",
  municipalities:
    "Communes actuelles : insee_code, name, department_code, population.",
  municipality_code_history:
    "Ancien code INSEE (2019, celui des cahiers) vers code actuel, pour les communes fusionnées ou recodées. Un code absent de cette table n'a pas changé.",
  place_page_counts:
    "Vue matérialisée : nombre de pages publiées et non masquées par lieu (code de département ou code INSEE).",
  word_page_counts:
    "Vue matérialisée : nombre de pages publiées et non masquées contenant chaque mot, par département (scope) ou pour toute la France (scope = 'FR').",
  reports:
    "Signalements de pages reçus par le formulaire du site (notebook_id, page, reason, comment, created_at). status vaut 'open' (pas encore traité), 'hidden' (page masquée) ou 'kept' (laissée en ligne) ; handled_by (identifiant Matrix du modérateur) et handled_at disent qui a tranché et quand. Signalements non traités : status = 'open', du plus ancien au plus récent.",
  bot_audit:
    "Journal de l'assistant Tchap : une ligne par demande (at, matrix_user, tool, params, outcome).",
};

function columnList(columns: readonly PgColumn[]): string {
  return columns
    .map((column) => `${column.name} ${column.getSQLType()}`)
    .join(", ");
}

// Le schéma n'exporte que des tables et des vues matérialisées.
type Relation = (typeof schema)[keyof typeof schema];

function relationOf(value: Relation): { name: string; columns: string } {
  if (is(value, PgTable)) {
    const { name, columns } = getTableConfig(value);
    return { name, columns: columnList(columns) };
  }
  const { name, selectedFields } = getMaterializedViewConfig(value);
  const columns = Object.values(selectedFields).filter((field) =>
    is(field, PgColumn),
  );
  return { name, columns: columnList(columns) };
}

// Le schéma tel que le décrit Drizzle : une ligne par table ou vue, ses
// colonnes et leur type, puis sa note s'il en a une.
export function describeSchema(): string {
  return Object.values(schema)
    .map(relationOf)
    .map(({ name, columns }) => {
      const note = TABLE_NOTES[name];
      const line = `- ${name}(${columns})`;
      return note === undefined ? line : `${line}\n  ${note}`;
    })
    .join("\n");
}
