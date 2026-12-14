import { getTableConfig } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { pages } from "../../db/schema";
import { TABLE_NOTES, describeSchema } from "./schema-description";

const description = describeSchema();

describe("describeSchema", () => {
  it("décrit les tables clés avec leurs colonnes et leur type", () => {
    for (const line of [
      "- notebooks(id text, imported_at timestamp with time zone, status text,",
      "- notebook_versions(notebook_id text, version integer,",
      "- municipalities(insee_code text, name text, department_code text, population integer,",
      "- departments(code text, name text, region_code text)",
      "- municipality_code_history(old_code text, current_code text,",
      "- bot_audit(id integer, at timestamp with time zone, matrix_user text,",
      "- place_page_counts(place text, page_count integer)",
      "- word_page_counts(scope text, word text, search_word text, stem text, page_count integer)",
      "- stem_page_counts(scope text, stem text, page_count integer)",
    ]) {
      expect(description).toContain(line);
    }
  });

  it("suit le schéma Drizzle : chaque colonne de pages y figure", () => {
    const columns = getTableConfig(pages).columns.map(
      (column) => `${column.name} ${column.getSQLType()}`,
    );

    expect(description).toContain(`- pages(${columns.join(", ")})`);
    expect(description).toContain("hidden_at timestamp with time zone");
  });

  it("place la note d'une table sous sa ligne", () => {
    expect(description).toContain(
      `embedding vector(1024))\n  ${TABLE_NOTES.chunks}`,
    );
    expect(description).toContain(
      "- alert_notices(key text, sent_at timestamp with time zone)\n-",
    );
  });

  it("n'annote que des tables du schéma", () => {
    for (const name of Object.keys(TABLE_NOTES)) {
      expect(description).toContain(`- ${name}(`);
    }
  });
});
