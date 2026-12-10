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
  it("lit les comptes précalculés de la France entière", async () => {
    fake.reply([["débat", 1200]]);

    await expect(suggestDebateWords("deba%", undefined)).resolves.toEqual([
      { word: "débat", contributionCount: 1200 },
    ]);
    const { sql, params } = onlyQuery();
    expect(sql).toContain('from "debate_word_counts"');
    expect(sql).toContain('"debate_word_counts"."search_word" like $2');
    expect(params).toEqual(["FR", "deba%", 8]);
  });

  it("additionne les départements d'un lieu", async () => {
    await suggestDebateWords("deba%", { kind: "departments", codes: ["38"] });

    expect(onlyQuery().params).toEqual(["38", "deba%", 8]);
  });

  it("lit les contributions d'une commune", async () => {
    fake.reply([["débat", 41]]);

    await suggestDebateWords("deba%", { kind: "municipality", code: "38544" });

    const { sql, params } = onlyQuery();
    expect(sql).toContain('unnest("debate_contributions"."words") as w');
    expect(sql).toContain("fold_accents(w.lexeme) like $3");
    expect(params).toEqual(["38544", "38544", "deba%", 8]);
  });
});
