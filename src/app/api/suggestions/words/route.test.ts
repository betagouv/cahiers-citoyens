import { beforeEach, expect, it, vi } from "vitest";
import { suggestKeywords } from "@/lib/page-search/suggest-keywords";
import { GET } from "./route";

vi.mock("@/lib/page-search/suggest-keywords", () => ({
  suggestKeywords: vi.fn(),
}));

const retraite = {
  word: "retraite",
  pageCount: 0,
  contributionCount: 0,
  reportCount: 1,
};

beforeEach(() => {
  vi.mocked(suggestKeywords).mockReset();
  vi.mocked(suggestKeywords).mockResolvedValue([retraite]);
});

function get(query: string) {
  return GET(new Request(`http://localhost/api/suggestions/words?${query}`));
}

it("cherche les mots d'une commune dans la source choisie", async () => {
  const response = await get("q=retr&place=71106&source=reports");

  expect(suggestKeywords).toHaveBeenCalledWith(
    "retr",
    { kind: "municipality", code: "71106" },
    "reports",
  );
  await expect(response.json()).resolves.toEqual({ suggestions: [retraite] });
});

it("cherche partout dans toute la France par défaut", async () => {
  await get("q=retr");

  expect(suggestKeywords).toHaveBeenCalledWith("retr", undefined, "all");
});

it("refuse un lieu invalide", async () => {
  const response = await get("q=retr&place=Charolles");

  expect(response.status).toBe(400);
  expect(suggestKeywords).not.toHaveBeenCalled();
});
