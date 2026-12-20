import { beforeEach, describe, expect, it, vi } from "vitest";
import { findReaderPages, listReaderPages } from "./reader-pages";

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

describe("findReaderPages", () => {
  it("lit les pages à partir du rang demandé, dans l'ordre des cahiers", async () => {
    fake.reply([
      [
        "CC_1",
        3,
        1200,
        1700,
        "Texte de la page",
        2,
        "Doubs",
        "25",
        "Pontarlier",
        "25462",
        "25300",
        2,
      ],
    ]);

    await expect(
      findReaderPages({ place: pontarlier, keyword: "" }, 20, 10),
    ).resolves.toEqual([
      {
        notebookId: "CC_1",
        number: 3,
        width: 1200,
        height: 1700,
        text: "Texte de la page",
        onlineVersion: 2,
        departmentName: "Doubs",
        departmentCode: "25",
        municipalityName: "Pontarlier",
        inseeCode: "25462",
        postalCode: "25300",
        notebookRank: 2,
      },
    ]);
    const [{ sql, params }] = fake.queries;
    expect(sql).toContain(
      'order by "notebooks"."municipality_name" asc nulls last, "pages"."notebook_id" asc, "pages"."number" asc limit $',
    );
    expect(sql).not.toContain("plainto_tsquery");
    expect(params.slice(-2)).toEqual([10, 20]);
  });

  it("filtre par mot-clé", async () => {
    await expect(
      findReaderPages({ place: pontarlier, keyword: "retraite" }, 0, 1),
    ).resolves.toEqual([]);

    const [{ sql, params }] = fake.queries;
    expect(sql).toContain(
      '"pages"."search" @@ (plainto_tsquery(\'french_folded\', $',
    );
    expect(params).toContain("retraite");
  });
});

describe("listReaderPages", () => {
  it("liste le texte de toutes les pages du filtre", async () => {
    fake.reply([["CC_1", 1, "Première page"]]);

    await expect(
      listReaderPages({ place: pontarlier, keyword: "" }),
    ).resolves.toEqual([
      { notebookId: "CC_1", number: 1, text: "Première page" },
    ]);
    expect(fake.queries[0].sql).not.toContain("limit");
  });
});
