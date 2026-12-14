import { sql } from "drizzle-orm";
import { beforeEach, expect, it, vi } from "vitest";
import { suggestStems } from "./stem-suggestions";

const fake = await vi.hoisted(async () => {
  const { createFakePostgres } = await import("../../test/fake-postgres");
  return createFakePostgres();
});
vi.mock("postgres", () => ({ default: fake.connect }));
vi.stubEnv("DATABASE_URL", "postgres://test/app");

beforeEach(() => {
  fake.reset();
});

it("garde la forme la plus fréquente de chaque racine, avec le compte de la racine", async () => {
  fake.reply([{ word: "âgées", stem: "age", count: 3 }]);

  await expect(
    suggestStems(
      {
        forms: sql`select stem, word, n from forms_source`,
        counts: sql`select stem, n from counts_source`,
      },
      8,
    ),
  ).resolves.toEqual([{ word: "âgées", stem: "age", count: 3 }]);
  const [{ sql: text, params }] = fake.queries;
  expect(text.replace(/\s+/g, " ").trim()).toBe(
    "with forms as (select stem, word, n from forms_source), best as ( select distinct on (stem) stem, word from forms where stem is not null order by stem, n desc, word ), counts as (select stem, n from counts_source) select best.word, best.stem, counts.n::int as count from best join counts on counts.stem = best.stem order by count desc, best.word limit $1",
  );
  expect(params).toEqual([8]);
});
