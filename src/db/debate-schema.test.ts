import { getTableConfig, type PgTable } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import {
  debateAnswers,
  debateContributions,
  debateForms,
  debateMeetingReports,
  debateQuestions,
} from "./debate-schema";

function foreignKeys(table: PgTable) {
  return getTableConfig(table).foreignKeys.map((foreignKey) => {
    const reference = foreignKey.reference();
    return {
      name: foreignKey.getName(),
      columns: reference.columns.map(({ name }) => name),
      table: getTableConfig(reference.foreignTable).name,
      onDelete: foreignKey.onDelete,
    };
  });
}

function checkNames(table: PgTable) {
  return getTableConfig(table).checks.map(({ name }) => name);
}

describe("debate schema", () => {
  it("rattache questions et contributions à leur formulaire", () => {
    expect(foreignKeys(debateQuestions)).toEqual([
      {
        name: "debate_questions_form_id_debate_forms_id_fk",
        columns: ["form_id"],
        table: "debate_forms",
        onDelete: "cascade",
      },
    ]);
    expect(foreignKeys(debateContributions)).toEqual([
      {
        name: "debate_contributions_form_id_debate_forms_id_fk",
        columns: ["form_id"],
        table: "debate_forms",
        onDelete: "cascade",
      },
    ]);
  });

  it("rattache chaque réponse à sa contribution et à sa question", () => {
    expect(foreignKeys(debateAnswers).map(({ table }) => table)).toEqual([
      "debate_contributions",
      "debate_questions",
    ]);
  });

  it("nomme la clé du compte rendu sous la limite de 63 caractères", () => {
    const [foreignKey] = foreignKeys(debateMeetingReports);
    expect(foreignKey).toEqual({
      name: "debate_meeting_reports_contribution_id_fk",
      columns: ["contribution_id"],
      table: "debate_contributions",
      onDelete: "cascade",
    });
  });

  it("indexe les mots (GIN) et le code postal de chaque contribution", () => {
    expect(
      getTableConfig(debateContributions).indexes.map(
        ({ config: { name, method } }) => [name, method],
      ),
    ).toEqual([
      ["debate_contributions_form_id_idx", "btree"],
      ["debate_contributions_department_code_idx", "btree"],
      ["debate_contributions_postal_code_idx", "btree"],
      ["debate_contributions_words_idx", "gin"],
      ["debate_contributions_search_idx", "gin"],
    ]);
  });

  it("contraint les valeurs fermées et les réponses vides", () => {
    expect(checkNames(debateForms)).toEqual([
      "debate_forms_kind_check",
      "debate_forms_theme_check",
      "debate_forms_theme_kind_check",
    ]);
    expect(checkNames(debateContributions)).toEqual([
      "debate_contributions_author_type_check",
      "debate_contributions_postal_code_check",
    ]);
    expect(checkNames(debateAnswers)).toEqual([
      "debate_answers_not_empty_check",
    ]);
    expect(checkNames(debateMeetingReports)).toEqual([
      "debate_meeting_reports_author_role_check",
      "debate_meeting_reports_themes_check",
      "debate_meeting_reports_participant_count_check",
    ]);
  });
});
