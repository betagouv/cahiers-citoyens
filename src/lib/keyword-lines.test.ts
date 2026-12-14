import { beforeEach, describe, expect, it, vi } from "vitest";
import { listKeywordLines } from "./keyword-lines";
import { matchingWords } from "./page-search/matching-words";

const fake = await vi.hoisted(async () => {
  const { createFakePostgres } = await import("../test/fake-postgres");
  return createFakePostgres();
});
vi.mock("postgres", () => ({ default: fake.connect }));
vi.stubEnv("DATABASE_URL", "postgres://test/app");
vi.mock("./page-search/matching-words", () => ({ matchingWords: vi.fn() }));

const BOX = [
  [
    [10.4, 20.6],
    [300, 20],
    [300, 60],
    [10, 60],
    [10.4, 20.6],
  ],
];

beforeEach(() => {
  fake.reset();
  vi.mocked(matchingWords).mockResolvedValue(
    new Set(["impôt", "impôts", "retraite"]),
  );
});

describe("listKeywordLines", () => {
  it("garde les lignes qui contiennent une forme du mot-clé, contour arrondi", async () => {
    fake.reply([
      [1, "Un impôt juste", BOX],
      [1, "Des impôts", BOX],
      [1, "Une taxe", BOX],
      [2, "RETRAITE", [[[1, 2]], [[5, 5]]]],
    ]);

    await expect(
      listKeywordLines("CC_1", 2, "impôt retraite"),
    ).resolves.toEqual([
      { page: 1, points: "10,21 300,20 300,60 10,60 10,21" },
      { page: 1, points: "10,21 300,20 300,60 10,60 10,21" },
      { page: 2, points: "1,2" },
    ]);
    expect(matchingWords).toHaveBeenCalledWith("impôt retraite");
    const [query] = fake.queries;
    expect(query.sql).toContain(
      'inner join "pages" on ("pages"."notebook_id" = "lines"."notebook_id" and "pages"."number" = "lines"."page")',
    );
    expect(query.sql).toContain(
      'where ("lines"."notebook_id" = $1 and "pages"."hidden_at" is null and "notebooks"."status" = $2 and "notebooks"."online_version" = $3)',
    );
    expect(query.sql).toContain(
      'order by "lines"."page" asc, "lines"."position" asc',
    );
    expect(query.params).toEqual(["CC_1", "published", 2]);
  });

  it("ne lit rien pour un mot-clé sans mot", async () => {
    vi.mocked(matchingWords).mockResolvedValue(new Set());
    await expect(listKeywordLines("CC_1", 2, "…")).resolves.toEqual([]);
    expect(fake.queries).toEqual([]);
  });
});
