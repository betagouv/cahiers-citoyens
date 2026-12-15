import { beforeEach, expect, it, vi } from "vitest";
import { findSimilarWords } from "./similar-words";

const fake = await vi.hoisted(async () => {
  const { createFakePostgres } = await import("../../test/fake-postgres");
  return createFakePostgres();
});
vi.mock("postgres", () => ({ default: fake.connect }));
vi.stubEnv("DATABASE_URL", "postgres://test/app");

beforeEach(() => {
  fake.reset();
});

it("cherche par trigrammes, au seuil posé pour la seule transaction", async () => {
  const row = {
    typed: "educaton",
    typedCount: 18,
    word: "éducation",
    searchWord: "education",
    stem: "educ",
    count: 60_000,
  };
  fake.reply([], [row]);

  await expect(findSimilarWords(["educaton", "ecolle"])).resolves.toEqual([
    row,
  ]);

  const [begin, threshold, search, commit] = fake.queries;
  expect(begin.sql).toBe("begin");
  expect(threshold.sql).toBe("set local pg_trgm.similarity_threshold = 0.5");
  expect(search.params).toEqual(["educaton", "ecolle"]);
  expect(search.sql).toContain("scope = 'FR' and search_word % typed.word");
  expect(commit.sql).toBe("commit");
});
