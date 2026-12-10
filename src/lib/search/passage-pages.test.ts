import { beforeEach, describe, expect, it, vi } from "vitest";
import { findPassagePages } from "./passage-pages";

const fake = await vi.hoisted(async () => {
  const { createFakePostgres } = await import("../../test/fake-postgres");
  return createFakePostgres();
});
vi.mock("postgres", () => ({ default: fake.connect }));
vi.stubEnv("DATABASE_URL", "postgres://test/app");

function passage(id: number, notebookId: string, page: number | null) {
  return { id, notebookId, page, content: `Passage ${id}` };
}

beforeEach(() => {
  fake.reset();
});

describe("findPassagePages", () => {
  it("rend chaque page citée une fois, dans l'ordre des passages", async () => {
    fake.reply([
      ["CC_1", 2, 1200, 1700, "Page deux", 1, "Charolles", "71", ["médecins"]],
      ["CC_9", 5, 1000, 1400, "Page cinq", null, null, null, []],
    ]);

    const result = await findPassagePages("plus de médecin", [
      passage(1, "CC_9", 5),
      passage(2, "CC_1", 2),
      passage(3, "CC_9", 5),
      passage(4, "OLD", null),
      passage(5, "CC_3", 1),
    ]);

    expect(result).toEqual([
      {
        notebookId: "CC_9",
        number: 5,
        width: 1000,
        height: 1400,
        text: "Page cinq",
        onlineVersion: null,
        notebookLabel: "Cahier CC_9",
        matchedWords: [],
      },
      {
        notebookId: "CC_1",
        number: 2,
        width: 1200,
        height: 1700,
        text: "Page deux",
        onlineVersion: 1,
        notebookLabel: "Charolles (71) : cahier citoyen",
        matchedWords: ["médecins"],
      },
    ]);
    const [{ sql, params }] = fake.queries;
    expect(sql).toContain('"notebooks"."status" = $');
    expect(sql).toContain('"pages"."hidden_at" is null');
    expect(params).toEqual(
      expect.arrayContaining(["plus de médecin", "CC_9", 5, "CC_1", 2]),
    );
    expect(sql).toContain("to_tsvector('french', m[1]) @@");
    expect(sql).toContain("char_length(m[1]) >= 3");
  });

  it("ne lit rien quand aucun passage ne cite de page", async () => {
    await expect(
      findPassagePages("x", [passage(1, "OLD", null)]),
    ).resolves.toEqual([]);
    expect(fake.queries).toHaveLength(0);
  });
});
