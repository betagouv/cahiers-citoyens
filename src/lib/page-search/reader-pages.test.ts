import { beforeEach, describe, expect, it, vi } from "vitest";
import { findReaderPage, listReaderPages } from "./reader-pages";

const fake = await vi.hoisted(async () => {
  const { createFakePostgres } = await import("../../test/fake-postgres");
  return createFakePostgres();
});
vi.mock("postgres", () => ({ default: fake.connect }));
vi.stubEnv("DATABASE_URL", "postgres://test/app");

const pontarlier = { kind: "municipality", code: "25462" } as const;

beforeEach(() => {
  fake.reset();
});

describe("findReaderPage", () => {
  it("lit la page de rang demandé, dans l'ordre des cahiers", async () => {
    fake.reply([["CC_1", 3, 1200, 1700, "Texte de la page", 2]]);

    await expect(
      findReaderPage({ place: pontarlier, keyword: "", notebookId: "" }, 3),
    ).resolves.toEqual({
      notebookId: "CC_1",
      number: 3,
      width: 1200,
      height: 1700,
      text: "Texte de la page",
      onlineVersion: 2,
    });
    const [{ sql, params }] = fake.queries;
    expect(sql).toContain(
      'order by "pages"."notebook_id" asc, "pages"."number" asc limit $',
    );
    expect(sql).not.toContain("plainto_tsquery");
    expect(params.slice(-2)).toEqual([1, 2]);
  });

  it("filtre par mot-clé et par cahier", async () => {
    await expect(
      findReaderPage(
        { place: pontarlier, keyword: "retraite", notebookId: "CC_2" },
        1,
      ),
    ).resolves.toBeUndefined();

    const [{ sql, params }] = fake.queries;
    expect(sql).toContain("plainto_tsquery('simple', $");
    expect(sql).toContain('"pages"."notebook_id" = $');
    expect(params).toContain("retraite");
    expect(params).toContain("CC_2");
  });
});

describe("listReaderPages", () => {
  it("liste le texte de toutes les pages du filtre", async () => {
    fake.reply([["CC_1", 1, "Première page"]]);

    await expect(
      listReaderPages({ place: pontarlier, keyword: "", notebookId: "" }),
    ).resolves.toEqual([
      { notebookId: "CC_1", number: 1, text: "Première page" },
    ]);
    expect(fake.queries[0].sql).not.toContain("limit");
  });
});
