import { beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_WORD_SUGGESTIONS, suggestWords } from "./suggest-words";

const fake = await vi.hoisted(async () => {
  const { createFakePostgres } = await import("../../test/fake-postgres");
  return createFakePostgres();
});
vi.mock("postgres", () => ({ default: fake.connect }));
vi.stubEnv("DATABASE_URL", "postgres://test/app");

beforeEach(() => {
  fake.reset();
});

function onlyQuery() {
  expect(fake.queries).toHaveLength(1);
  const [{ sql, params }] = fake.queries;
  return { sql: sql.replace(/\s+/g, " "), params };
}

describe("suggestWords", () => {
  it("ne cherche rien avant deux lettres", async () => {
    await expect(suggestWords(" r ", undefined)).resolves.toEqual([]);
    expect(fake.queries).toEqual([]);
  });

  it("lit les formes et les racines précalculées de la France entière", async () => {
    fake.reply([
      { word: "retraite", stem: "retrait", count: 7 },
      { word: "rétrocession", stem: "retrocess", count: 2 },
    ]);

    await expect(suggestWords("Rétr", undefined)).resolves.toEqual([
      { word: "retraite", stem: "retrait", pageCount: 7 },
      { word: "rétrocession", stem: "retrocess", pageCount: 2 },
    ]);
    const { sql, params } = onlyQuery();
    expect(sql).toContain(
      'with forms as ((select "stem", "word", sum("page_count") as "n" from "word_page_counts" where ("word_page_counts"."scope" in ($1) and "word_page_counts"."search_word" like $2) group by "word_page_counts"."stem", "word_page_counts"."word"))',
    );
    expect(sql).toContain(
      'counts as ((select "stem", sum("page_count") as "n" from "stem_page_counts" where ("stem_page_counts"."scope" in ($3) and "stem_page_counts"."stem" in (select stem from best)) group by "stem_page_counts"."stem"))',
    );
    expect(params).toEqual(["FR", "retr%", "FR", MAX_WORD_SUGGESTIONS]);
  });

  it("additionne les départements d'un lieu", async () => {
    await suggestWords("retr", { kind: "departments", codes: ["971", "972"] });

    expect(onlyQuery().params).toEqual([
      "971",
      "972",
      "retr%",
      "971",
      "972",
      MAX_WORD_SUGGESTIONS,
    ]);
  });

  it("lit directement les pages d'une commune, mots puis racines", async () => {
    fake.reply([{ word: "retraite", stem: "retrait", count: 1 }]);

    await expect(
      suggestWords("retr", { kind: "municipality", code: "71106" }),
    ).resolves.toEqual([{ word: "retraite", stem: "retrait", pageCount: 1 }]);
    const { sql, params } = onlyQuery();
    expect(sql).toContain(
      'select keyword_stem(w.lexeme) as "stem", w.lexeme as "word", count(*) as "n"',
    );
    expect(sql).toContain('cross join lateral unnest("pages"."words") as w');
    expect(sql).toContain("fold_accents(w.lexeme) like $4");
    expect(sql).toContain('cross join lateral unnest("pages"."search") as s');
    expect(sql).toContain("s.lexeme in (select stem from best)");
    expect(params).toEqual([
      "published",
      "71106",
      "71106",
      "retr%",
      "published",
      "71106",
      "71106",
      MAX_WORD_SUGGESTIONS,
    ]);
  });
});
