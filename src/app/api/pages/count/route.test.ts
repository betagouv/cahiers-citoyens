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
  vi.mocked(countContributions).mockResolvedValue(40);
});

function get(query: string) {
  return GET(new Request(`http://localhost/api/pages/count?${query}`));
}

const charolles = { kind: "municipality", code: "71106" };

it("compte les pages et les contributions d'un lieu et d'un mot-clé", async () => {
  const response = await get("place=71106&q=%20retraite%20");

  expect(countPages).toHaveBeenCalledWith(charolles, "retraite");
  expect(countContributions).toHaveBeenCalledWith(charolles, "retraite", {});
  expect(response.headers.get("cache-control")).toContain("s-maxage=300");
  await expect(response.json()).resolves.toEqual({
    pageCount: 7,
    contributionCount: 40,
  });
});

it("ne compte que la source choisie", async () => {
  await expect(
    (await get("q=retraite&source=notebooks")).json(),
  ).resolves.toEqual({ pageCount: 7, contributionCount: 0 });
  expect(countContributions).not.toHaveBeenCalled();

  await expect((await get("q=retraite&source=debate")).json()).resolves.toEqual(
    { pageCount: 0, contributionCount: 40 },
  );
  expect(countPages).toHaveBeenCalledOnce();
  expect(countContributions).toHaveBeenCalledWith(undefined, "retraite", {});
});

it("filtre les contributions par thème et format, pour le seul Grand Débat", async () => {
  const query =
    "q=retraite&theme=transition-ecologique&format=contribution-libre";

  await get(`${query}&source=debate`);
  expect(countContributions).toHaveBeenLastCalledWith(undefined, "retraite", {
    theme: "ecological_transition",
    format: "online_contribution",
  });

  await get(query);
  expect(countContributions).toHaveBeenLastCalledWith(
    undefined,
    "retraite",
    {},
  );
});

it("ne compte pas toutes les contributions de France sans lieu ni mot", async () => {
  await expect((await get("source=debate")).json()).resolves.toEqual({
    pageCount: 0,
    contributionCount: 0,
  });
  expect(countContributions).not.toHaveBeenCalled();
});

it("compte un thème choisi seul", async () => {
  const response = await get("theme=transition-ecologique&source=debate");

  await expect(response.json()).resolves.toEqual({
    pageCount: 0,
    contributionCount: 40,
  });
});

it("refuse un lieu invalide", async () => {
  const response = await get("place=Charolles&q=retraite");

  expect(response.status).toBe(400);
  expect(countPages).not.toHaveBeenCalled();
});

it("compte le mot corrigé, ou la saisie avec `exact=1`", async () => {
  await get("q=educaton");

  expect(countPages).toHaveBeenCalledWith(undefined, "éducation");
  expect(countContributions).toHaveBeenCalledWith(undefined, "éducation", {});

  await get("q=educaton&exact=1");
  expect(countPages).toHaveBeenLastCalledWith(undefined, "educaton");
});
