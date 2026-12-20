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
  vi.mocked(suggestDebateWords).mockImplementation(
    async (_pattern, _place, source) =>
      source === "reports"
        ? [{ word: "débat", stem: "debat", count: 1 }]
        : [
            { word: "débats", stem: "debat", count: 24 },
            { word: "débattre", stem: "debattr", count: 5 },
            { word: "débarquer", stem: "debarqu", count: 5 },
          ],
  );
});

it("ne cherche rien avant deux lettres", async () => {
  await expect(suggestKeywords(" d ", undefined, "all")).resolves.toEqual([]);
  expect(suggestWords).not.toHaveBeenCalled();
});

it("réunit les trois parts par racine, sous la forme des pages, les plus fréquentes d'abord", async () => {
  await expect(suggestKeywords("Déba", vienne, "all")).resolves.toEqual([
    { word: "débat", pageCount: 2, contributionCount: 24, reportCount: 1 },
    { word: "débarquer", pageCount: 0, contributionCount: 5, reportCount: 0 },
    { word: "débattre", pageCount: 0, contributionCount: 5, reportCount: 0 },
  ]);
  expect(suggestWords).toHaveBeenCalledWith("Déba", vienne);
  expect(vi.mocked(suggestDebateWords).mock.calls).toEqual([
    ["deba%", vienne, "contributions"],
    ["deba%", vienne, "reports"],
  ]);
});

it("ne compte que les comptes rendus en source comptes rendus", async () => {
  await expect(suggestKeywords("deba", undefined, "reports")).resolves.toEqual([
    { word: "débat", pageCount: 0, contributionCount: 0, reportCount: 1 },
  ]);
  expect(suggestWords).not.toHaveBeenCalled();
  expect(vi.mocked(suggestDebateWords).mock.calls).toEqual([
    ["deba%", undefined, "reports"],
  ]);
});

it("ne cherche que dans les cahiers en source cahiers", async () => {
  await suggestKeywords("deba", undefined, "notebooks");

  expect(suggestDebateWords).not.toHaveBeenCalled();
  expect(suggestWords).toHaveBeenCalledOnce();
});
