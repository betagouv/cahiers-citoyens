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
  vi.mocked(countContributions).mockResolvedValue(40);
});

it("compte les pages et toutes les contributions", async () => {
  await expect(countResults({ ...search, source: "all" })).resolves.toEqual({
    pageCount: 7,
    contributionCount: 40,
  });
  expect(countPages).toHaveBeenCalledWith(loiret, "eau");
  expect(countContributions).toHaveBeenCalledWith(loiret, "eau", undefined);
});

it("ne compte que la source cherchée", async () => {
  await expect(
    countResults({ ...search, source: "notebooks" }),
  ).resolves.toEqual({ pageCount: 7, contributionCount: 0 });
  await expect(countResults({ ...search, source: "reports" })).resolves.toEqual(
    { pageCount: 0, contributionCount: 40 },
  );
  expect(countContributions).toHaveBeenCalledWith(loiret, "eau", "reports");
  expect(countContributions).toHaveBeenCalledTimes(1);
});

it("ne compte pas toute la France sans critère", async () => {
  await expect(
    countResults({ source: "contributions", place: undefined, keyword: "" }),
  ).resolves.toEqual({ pageCount: 0, contributionCount: 0 });
  expect(countPages).not.toHaveBeenCalled();
  expect(countContributions).not.toHaveBeenCalled();
});
