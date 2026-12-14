import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { parseKeywordQuery } from "./keyword-query";
import { keywordTsQuery } from "./keyword-ts-query";

const dialect = new PgDialect();

function render(input: string) {
  const { sql, params } = dialect.sqlToQuery(
    keywordTsQuery(parseKeywordQuery(input)),
  );
  return { sql, params };
}

describe("keywordTsQuery", () => {
  it("exige chaque mot, sous toutes ses formes", () => {
    expect(render("les personnes âgées")).toEqual({
      sql: "(plainto_tsquery('french_folded', $1) && plainto_tsquery('french_folded', $2))",
      params: ["personnes", "âgées"],
    });
  });

  it("cherche une expression, ses mots à la suite", () => {
    expect(render("santé « personnes âgées »")).toEqual({
      sql: "(plainto_tsquery('french_folded', $1) && phraseto_tsquery('french_folded', $2))",
      params: ["santé", "personnes âgées"],
    });
  });

  it("ne trouve rien sans terme", () => {
    expect(render("")).toEqual({ sql: "''::tsquery", params: [] });
  });
});
