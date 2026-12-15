import { beforeEach, describe, expect, it, vi } from "vitest";
import { UNSAFE_KEYWORD_LABEL, safeKeyword } from "./safe-keyword";

const fake = await vi.hoisted(async () => {
  const { createFakePostgres } = await import("../../test/fake-postgres");
  return createFakePostgres();
});
vi.mock("postgres", () => ({ default: fake.connect }));
vi.stubEnv("DATABASE_URL", "postgres://test/app");

beforeEach(() => {
  fake.reset();
});

describe("safeKeyword", () => {
  it("envoie les mots courants, en minuscules et sans mots vides", async () => {
    fake.reply([
      { search_word: "perte" },
      { search_word: "pouvoir" },
      { search_word: "achat" },
    ]);

    await expect(safeKeyword("La Perte de « pouvoir d’achat »")).resolves.toBe(
      "perte pouvoir achat",
    );
    const [query] = fake.queries;
    expect(query.sql).toContain("scope = 'FR'");
    expect(query.params).toEqual([
      "perte",
      "pouvoir",
      "achat",
      "perte",
      "pouvoir",
      "achat",
      200,
    ]);
  });

  it("compte une fois un mot répété, accents confondus", async () => {
    fake.reply([{ search_word: "ecole" }]);

    await expect(safeKeyword("école ecole")).resolves.toBe("école ecole");
  });

  it("remplace toute la saisie dès qu'un mot est rare ou inconnu", async () => {
    fake.reply([{ search_word: "maire" }]);

    await expect(safeKeyword("maire Quesnoy")).resolves.toBe(
      UNSAFE_KEYWORD_LABEL,
    );
  });

  it.each([
    "retraite 2019",
    "odile@exemple.fr",
    "école eau santé route train",
    "??",
    "Marie Martin",
  ])("écarte « %s » sans interroger la base", async (keyword) => {
    await expect(safeKeyword(keyword)).resolves.toBe("(mot rare ou inconnu)");
    expect(fake.queries).toEqual([]);
  });
});
