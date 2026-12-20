import { beforeEach, expect, it, vi } from "vitest";
import { suggestDebateWords } from "@/lib/debate-search/suggest-debate-words";
import { suggestKeywords } from "./suggest-keywords";
import { suggestWords } from "./suggest-words";

vi.mock("./suggest-words", () => ({
  MAX_WORD_SUGGESTIONS: 3,
  suggestWords: vi.fn(),
}));
vi.mock("@/lib/debate-search/suggest-debate-words", () => ({
  suggestDebateWords: vi.fn(),
}));

const vienne = { kind: "municipality", code: "38544" } as const;

beforeEach(() => {
  vi.mocked(suggestWords).mockReset();
  vi.mocked(suggestWords).mockResolvedValue([
    { word: "débat", stem: "debat", pageCount: 2 },
    { word: "débattu", stem: "debattu", pageCount: 1 },
  ]);
  vi.mocked(suggestDebateWords).mockReset();
  vi.mocked(suggestDebateWords).mockResolvedValue([
    { word: "débats", stem: "debat", contributionCount: 41 },
    { word: "débattre", stem: "debattr", contributionCount: 5 },
    { word: "débarquer", stem: "debarqu", contributionCount: 5 },
  ]);
});

it("ne cherche rien avant deux lettres", async () => {
  await expect(suggestKeywords(" d ", undefined, "all")).resolves.toEqual([]);
  expect(suggestWords).not.toHaveBeenCalled();
});

it("réunit les deux sources par racine, sous la forme des pages, les plus fréquentes d'abord", async () => {
  await expect(suggestKeywords("Déba", vienne, "all")).resolves.toEqual([
    { word: "débat", pageCount: 2, contributionCount: 41 },
    { word: "débarquer", pageCount: 0, contributionCount: 5 },
    { word: "débattre", pageCount: 0, contributionCount: 5 },
  ]);
  expect(suggestWords).toHaveBeenCalledWith("Déba", vienne);
  expect(suggestDebateWords).toHaveBeenCalledWith("deba%", vienne);
});

it("ne cherche que dans la source choisie", async () => {
  await suggestKeywords("deba", undefined, "notebooks");
  expect(suggestDebateWords).not.toHaveBeenCalled();

  await expect(suggestKeywords("deba", undefined, "reports")).resolves.toEqual([
    { word: "débats", pageCount: 0, contributionCount: 41 },
    { word: "débarquer", pageCount: 0, contributionCount: 5 },
    { word: "débattre", pageCount: 0, contributionCount: 5 },
  ]);
  expect(suggestWords).toHaveBeenCalledOnce();
});
