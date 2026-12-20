import { sql } from "drizzle-orm";
import {
  check,
  date,
  foreignKey,
  index,
  integer,
  pgMaterializedView,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";
import {
  AUTHOR_TYPES,
  DEBATE_THEMES,
  FORM_KINDS,
  MEETING_ROLES,
} from "../debate/contribution";
import { sqlInList } from "./sql-in-list";
import { tsvector } from "./tsvector";

// Un formulaire de l'export : un fichier, identifié par son nom sans extension
// (`democratie-et-citoyennete`, `questionnaire-democratie-et-citoyennete`,
// `cr-ril`).
export const debateForms = pgTable(
  "debate_forms",
  {
    id: text("id").primaryKey(),
    kind: text("kind", { enum: FORM_KINDS }).notNull(),
    // Vide pour les comptes rendus : chacun liste ses thèmes.
    theme: text("theme", { enum: DEBATE_THEMES }),
    title: text("title").notNull(),
  },
  (table) => [
    check(
      "debate_forms_kind_check",
      sql`${table.kind} in ${sqlInList(FORM_KINDS)}`,
    ),
    check(
      "debate_forms_theme_check",
      sql`${table.theme} in ${sqlInList(DEBATE_THEMES)}`,
    ),
    check(
      "debate_forms_theme_kind_check",
      sql`(${table.theme} is null) = (${table.kind} = 'local_meeting_report')`,
    ),
  ],
);

// `id` est l'identifiant de la plateforme (`UXVlc3Rpb246MTA3`, base64 de
// « Question:107 »), sans le « Q » que l'export CSV ajoute en tête de colonne.
// Les questions des comptes rendus, sans identifiant, prennent `cr-ril/<champ>`.
export const debateQuestions = pgTable(
  "debate_questions",
  {
    id: text("id").primaryKey(),
    formId: text("form_id")
      .notNull()
      .references(() => debateForms.id, { onDelete: "cascade" }),
    // Rang de la colonne dans le fichier, à partir de 1.
    position: integer("position").notNull(),
    title: text("title").notNull(),
  },
  (table) => [
    unique("debate_questions_form_id_position_key").on(
      table.formId,
      table.position,
    ),
  ],
);

// Une contribution publiée. Les contributions mises à la corbeille, les
// brouillons et les comptes rendus modérés ne sont pas importés. Les dates de
// l'export, sans fuseau, sont à l'heure de Paris.
export const debateContributions = pgTable(
  "debate_contributions",
  {
    // Identifiant de la plateforme. Un compte rendu, qui n'en a pas, prend
    // l'empreinte de sa ligne pour qu'un nouvel import le retrouve.
    id: text("id").primaryKey(),
    formId: text("form_id")
      .notNull()
      .references(() => debateForms.id, { onDelete: "cascade" }),
    // Contributions en ligne seulement.
    reference: text("reference"),
    title: text("title"),
    // Pseudonyme de la plateforme, le même d'un formulaire à l'autre.
    authorId: text("author_id"),
    authorType: text("author_type", { enum: AUTHOR_TYPES }),
    // Cinq chiffres. La saisie de la plateforme en compte souvent deux ou
    // quatre : l'import complète ce qui peut l'être et laisse vide le reste.
    // Une commune trouve ses contributions par `municipalities.postal_codes`.
    postalCode: text("postal_code"),
    // Déduit du code postal, ou donné par le compte rendu. Vide s'il ne
    // désigne aucun département de `departments`.
    departmentCode: text("department_code"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
    // Mots des réponses ouvertes, tels qu'écrits, comme `pages.words` : une
    // contribution est un résultat de la recherche par mot-clé. Calculé par
    // l'import, les réponses étant dans une autre table. Vide sans réponse
    // ouverte (questionnaires rapides).
    words: tsvector("words"),
    // Les mêmes réponses pour la recherche par mot-clé, comme `pages.search` :
    // configuration `french_folded`, calculée par l'import.
    search: tsvector("search"),
    // Masquée par l'équipe (contenu signalé), comme `pages.hidden_at`.
    hiddenAt: timestamp("hidden_at", { withTimezone: true }),
  },
  (table) => [
    check(
      "debate_contributions_author_type_check",
      sql`${table.authorType} in ${sqlInList(AUTHOR_TYPES)}`,
    ),
    check(
      "debate_contributions_postal_code_check",
      sql`${table.postalCode} ~ '^[0-9]{5}$'`,
    ),
    index("debate_contributions_form_id_idx").on(table.formId),
    index("debate_contributions_department_code_idx").on(table.departmentCode),
    index("debate_contributions_postal_code_idx").on(table.postalCode),
    index("debate_contributions_words_idx").using("gin", table.words),
    index("debate_contributions_search_idx").using("gin", table.search),
  ],
);

// Une réponse non vide. Question ouverte : `text`. Question fermée : les
// libellés cochés dans `choices`, et la saisie libre « Autre » dans `text`.
export const debateAnswers = pgTable(
  "debate_answers",
  {
    contributionId: text("contribution_id")
      .notNull()
      .references(() => debateContributions.id, { onDelete: "cascade" }),
    questionId: text("question_id")
      .notNull()
      .references(() => debateQuestions.id, { onDelete: "cascade" }),
    text: text("text"),
    choices: text("choices")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
  },
  (table) => [
    primaryKey({
      name: "debate_answers_pkey",
      columns: [table.contributionId, table.questionId],
    }),
    check(
      "debate_answers_not_empty_check",
      sql`${table.text} is not null or cardinality(${table.choices}) > 0`,
    ),
    index("debate_answers_question_id_idx").on(table.questionId),
  ],
);

// Ce qu'un compte rendu de réunion d'initiative locale ajoute à sa
// contribution. Ses quatre questions ouvertes sont dans `debate_answers`.
export const debateMeetingReports = pgTable(
  "debate_meeting_reports",
  {
    contributionId: text("contribution_id").primaryKey(),
    authorRole: text("author_role", { enum: MEETING_ROLES }),
    participantCount: integer("participant_count"),
    meetingDate: date("meeting_date", { mode: "string" }),
    themes: text("themes", { enum: DEBATE_THEMES })
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    municipalityName: text("municipality_name"),
    // Page de l'événement sur la plateforme, aujourd'hui fermée.
    eventUrl: text("event_url"),
    // Saisies libres : un lien, ou une phrase qui décrit le support.
    photos: text("photos"),
    video: text("video"),
    documents: text("documents"),
  },
  (table) => [
    // Nommée : le nom par défaut dépasse les 63 caractères de Postgres.
    foreignKey({
      name: "debate_meeting_reports_contribution_id_fk",
      columns: [table.contributionId],
      foreignColumns: [debateContributions.id],
    }).onDelete("cascade"),
    check(
      "debate_meeting_reports_author_role_check",
      sql`${table.authorRole} in ${sqlInList(MEETING_ROLES)}`,
    ),
    check(
      "debate_meeting_reports_themes_check",
      sql`${table.themes} <@ ${sql.raw(`array[${DEBATE_THEMES.map((theme) => `'${theme}'`).join(", ")}]::text[]`)}`,
    ),
    check(
      "debate_meeting_reports_participant_count_check",
      sql`${table.participantCount} >= 0`,
    ),
  ],
);

// Nombre de contributions visibles qui contiennent chaque mot, par département
// (`scope` = code) et pour toute la France (`scope` = 'FR'), `search_word`
// replié par `fold_accents`, `stem` sa racine `french_folded`, et parmi elles
// les comptes rendus de réunions locales (`report_count`). Créée par
// `0014_debate-word-counts.sql`, refaite avec `stem` par
// `0017_tolerant-keyword-search.sql`, avec `report_count` par
// `0020_debate-report-counts.sql` (`.existing()` : drizzle-kit ne la gère
// pas), recalculée par l'import.
export const debateWordCounts = pgMaterializedView("debate_word_counts", {
  scope: text("scope").notNull(),
  word: text("word").notNull(),
  searchWord: text("search_word").notNull(),
  stem: text("stem"),
  contributionCount: integer("contribution_count").notNull(),
  reportCount: integer("report_count").notNull(),
}).existing();

// Nombre de contributions visibles qui contiennent chaque racine de
// `debate_contributions.search`, comme `stem_page_counts` pour les pages, et
// parmi elles les comptes rendus. Créée par `0017_tolerant-keyword-search.sql`,
// refaite par `0020_debate-report-counts.sql`, recalculée par l'import.
export const debateStemCounts = pgMaterializedView("debate_stem_counts", {
  scope: text("scope").notNull(),
  stem: text("stem").notNull(),
  contributionCount: integer("contribution_count").notNull(),
  reportCount: integer("report_count").notNull(),
}).existing();

// Nombre de contributions visibles par lieu : code de département, code INSEE
// actuel, ou code de 2019 d'une commune fusionnée depuis ; parmi elles, les
// comptes rendus. Créée par `0015_place-contribution-counts.sql`, refaite par
// `0020_debate-report-counts.sql` (`.existing()`), recalculée par l'import.
export const placeContributionCounts = pgMaterializedView(
  "place_contribution_counts",
  {
    place: text("place").notNull(),
    contributionCount: integer("contribution_count").notNull(),
    reportCount: integer("report_count").notNull(),
  },
).existing();
