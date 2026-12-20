import { beforeEach, describe, expect, it, vi } from "vitest";
import { suggestDebateWords } from "./suggest-debate-words";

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

describe("suggestDebateWords", () => {
  it("lit les formes et les racines précalculées de la France entière", async () => {
    fake.reply([{ word: "débat", stem: "debat", count: 1200 }]);

    await expect(
      suggestDebateWords("deba%", undefined, "contributions"),
    ).resolves.toEqual([{ word: "débat", stem: "debat", count: 1200 }]);
    const { sql, params } = onlyQuery();
    expect(sql).toContain('from "debate_word_counts"');
    expect(sql).toContain('"debate_word_counts"."search_word" like $2');
    expect(sql).toContain(
      'sum(("debate_word_counts"."contribution_count" - "debate_word_counts"."report_count"))',
    );
    expect(sql).toContain('from "debate_stem_counts"');
    expect(sql).toContain(
      '"debate_stem_counts"."stem" in (select stem from best)',
    );
    expect(sql).toContain(
      '("debate_stem_counts"."contribution_count" - "debate_stem_counts"."report_count") > 0',
    );
    expect(params).toEqual(["FR", "deba%", "FR", 8]);
  });

  it("ne compte que les comptes rendus des départements d'un lieu", async () => {
    await suggestDebateWords(
      "deba%",
      { kind: "departments", codes: ["38"] },
      "reports",
    );

    const { sql, params } = onlyQuery();
    expect(sql).toContain('sum("debate_word_counts"."report_count")');
    expect(sql).toContain('"debate_stem_counts"."report_count" > 0');
    expect(sql).not.toContain("contribution_count");
    expect(params).toEqual(["38", "deba%", "38", 8]);
  });

  it("lit les contributions d'une commune, mots puis racines", async () => {
    fake.reply([{ word: "débat", stem: "debat", count: 41 }]);

    await suggestDebateWords(
      "deba%",
      { kind: "municipality", code: "38544" },
      "reports",
    );

    const { sql, params } = onlyQuery();
    expect(sql).toContain('unnest("debate_contributions"."words") as w');
    expect(sql).toContain(
      `"debate_contributions"."form_id" in (select id from "debate_forms" where kind = 'local_meeting_report')`,
    );
    expect(sql).toContain("fold_accents(w.lexeme) like $3");
    expect(sql).toContain('unnest("debate_contributions"."search") as s');
    expect(params).toEqual(["38544", "38544", "deba%", "38544", "38544", 8]);
  });
});
