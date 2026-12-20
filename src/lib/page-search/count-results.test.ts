import { beforeEach, expect, it, vi } from "vitest";
import { countContributions } from "@/lib/debate-search/list-contributions";
import { countPages } from "./count-pages";
import { countResults } from "./count-results";

vi.mock("./count-pages", () => ({ countPages: vi.fn() }));
vi.mock("@/lib/debate-search/list-contributions", () => ({
  countContributions: vi.fn(),
}));

const loiret = { kind: "departments", codes: ["45"] } as const;
const search = { place: loiret, keyword: "eau" };

beforeEach(() => {
  vi.mocked(countPages).mockReset();
  vi.mocked(countPages).mockResolvedValue(7);
  vi.mocked(countContributions).mockReset();
  vi.mocked(countContributions).mockImplementation(
    async (_place, _keyword, source) => (source === "reports" ? 2 : 40),
  );
});

it("compte chaque part de toutes les sources comme la liste, sans compte global des contributions", async () => {
  await expect(countResults({ ...search, source: "all" })).resolves.toEqual({
    pageCount: 7,
    contributionCount: 40,
    reportCount: 2,
  });
  expect(countPages).toHaveBeenCalledWith(loiret, "eau");
  expect(vi.mocked(countContributions).mock.calls).toEqual([
    [loiret, "eau", "contributions"],
    [loiret, "eau", "reports"],
  ]);
});

it("ne compte que la source cherchée", async () => {
  await expect(
    countResults({ ...search, source: "notebooks" }),
  ).resolves.toEqual({ pageCount: 7, contributionCount: 0, reportCount: 0 });
  await expect(countResults({ ...search, source: "reports" })).resolves.toEqual(
    { pageCount: 0, contributionCount: 0, reportCount: 2 },
  );
  expect(vi.mocked(countContributions).mock.calls).toEqual([
    [loiret, "eau", "reports"],
  ]);
});

it("ne compte pas toute la France sans critère", async () => {
  await expect(
    countResults({ source: "contributions", place: undefined, keyword: "" }),
  ).resolves.toEqual({ pageCount: 0, contributionCount: 0, reportCount: 0 });
  expect(countPages).not.toHaveBeenCalled();
  expect(countContributions).not.toHaveBeenCalled();
});
