import { beforeEach, expect, it, vi } from "vitest";
import { countContributions } from "@/lib/debate-search/list-contributions";
import { countPages } from "@/lib/page-search/count-pages";
import { GET } from "./route";

vi.mock("@/lib/page-search/searched-keyword", () => ({
  searchedKeyword: async (keyword: string, exact: boolean) =>
    keyword === "educaton" && !exact ? "éducation" : keyword,
}));
vi.mock("@/lib/page-search/count-pages", () => ({ countPages: vi.fn() }));
vi.mock("@/lib/debate-search/list-contributions", () => ({
  countContributions: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(countPages).mockReset();
  vi.mocked(countPages).mockResolvedValue(7);
  vi.mocked(countContributions).mockReset();
  vi.mocked(countContributions).mockImplementation(
    async (_place, _keyword, source) => (source === "reports" ? 1 : 24),
  );
});

function get(query: string) {
  return GET(new Request(`http://localhost/api/pages/count?${query}`));
}

const charolles = { kind: "municipality", code: "71106" };

it("compte les pages, les contributions et les comptes rendus d'un lieu et d'un mot-clé", async () => {
  const response = await get("place=71106&q=%20retraite%20");

  expect(countPages).toHaveBeenCalledWith(charolles, "retraite");
  expect(response.headers.get("cache-control")).toContain("s-maxage=300");
  await expect(response.json()).resolves.toEqual({
    pageCount: 7,
    contributionCount: 24,
    reportCount: 1,
  });
});

it("ne compte que la source choisie", async () => {
  await expect(
    (await get("q=retraite&source=notebooks")).json(),
  ).resolves.toEqual({ pageCount: 7, contributionCount: 0, reportCount: 0 });
  expect(countContributions).not.toHaveBeenCalled();

  await expect(
    (await get("q=retraite&source=reports")).json(),
  ).resolves.toEqual({ pageCount: 0, contributionCount: 0, reportCount: 1 });
  expect(countPages).toHaveBeenCalledOnce();
  expect(countContributions).toHaveBeenCalledWith(
    undefined,
    "retraite",
    "reports",
  );
});

it("ne compte pas toutes les contributions de France sans lieu ni mot", async () => {
  await expect((await get("source=contributions")).json()).resolves.toEqual({
    pageCount: 0,
    contributionCount: 0,
    reportCount: 0,
  });
  expect(countContributions).not.toHaveBeenCalled();
});

it("refuse un lieu invalide", async () => {
  const response = await get("place=Charolles&q=retraite");

  expect(response.status).toBe(400);
  expect(countPages).not.toHaveBeenCalled();
});

it("compte le mot corrigé, ou la saisie avec `exact=1`", async () => {
  await get("q=educaton");

  expect(countPages).toHaveBeenCalledWith(undefined, "éducation");
  expect(countContributions).toHaveBeenCalledWith(
    undefined,
    "éducation",
    "contributions",
  );

  await get("q=educaton&exact=1");
  expect(countPages).toHaveBeenLastCalledWith(undefined, "educaton");
});
