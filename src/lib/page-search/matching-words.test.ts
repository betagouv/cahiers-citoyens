import { beforeEach, describe, expect, it, vi } from "vitest";
import { matchingWords } from "./matching-words";

const fake = await vi.hoisted(async () => {
  const { createFakePostgres } = await import("../../test/fake-postgres");
  return createFakePostgres();
});
vi.mock("postgres", () => ({ default: fake.connect }));
vi.stubEnv("DATABASE_URL", "postgres://test/app");

beforeEach(() => {
  fake.reset();
});

describe("matchingWords", () => {
  it("ne lit rien sans mot-clé", async () => {
    await expect(matchingWords("")).resolves.toEqual(new Set());
    expect(fake.queries).toEqual([]);
  });

  it("réunit les formes des racines du mot-clé, pages et contributions, et les mots saisis", async () => {
    fake.reply([["âgée"], ["Âgés"], ["personne"]]);

    await expect(
      matchingWords('les "Personnes âgées" peut-être'),
    ).resolves.toEqual(
      new Set([
        "peut",
        "être",
        "personnes",
        "âgées",
        "âgée",
        "âgés",
        "personne",
      ]),
    );
    const [{ sql, params }] = fake.queries;
    expect(sql).toBe(
      `(select "word" from "word_page_counts" where ("word_page_counts"."scope" = $1 and "word_page_counts"."stem" = any(array(select lexeme from unnest(to_tsvector('french_folded', $2)))))) union (select "word" from "debate_word_counts" where ("debate_word_counts"."scope" = $3 and "debate_word_counts"."stem" = any(array(select lexeme from unnest(to_tsvector('french_folded', $4))))))`,
    );
    expect(params).toEqual([
      "FR",
      "peut-être Personnes âgées",
      "FR",
      "peut-être Personnes âgées",
    ]);
  });
});
