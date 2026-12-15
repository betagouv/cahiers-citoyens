import { beforeEach, expect, it, vi } from "vitest";
import { countContributions } from "@/lib/debate-search/list-contributions";
import { countPages } from "./count-pages";
import { countResults } from "./count-results";

vi.mock("./count-pages", () => ({ countPages: vi.fn() }));
vi.mock("@/lib/debate-search/list-contributions", () => ({
  countContributions: vi.fn(),
}));

const loiret = { kind: "departments", codes: ["45"] } as const;
const theme = "ecological_transition";

beforeEach(() => {
  vi.mocked(countPages).mockReset();
  vi.mocked(countPages).mockResolvedValue(7);
  vi.mocked(countContributions).mockReset();
  vi.mocked(countContributions).mockResolvedValue(40);
});

it("compte les deux sources, sans les filtres du Grand Débat", async () => {
  await expect(
    countResults({ source: "all", place: loiret, keyword: "eau", theme }),
  ).resolves.toEqual({ pageCount: 7, contributionCount: 40 });
  expect(countPages).toHaveBeenCalledWith(loiret, "eau");
  expect(countContributions).toHaveBeenCalledWith(loiret, "eau", {});
});

it("ne compte pas la source non cherchée", async () => {
  const search = { place: loiret, keyword: "eau" };

  await expect(
    countResults({ ...search, source: "notebooks" }),
  ).resolves.toEqual({ pageCount: 7, contributionCount: 0 });
  await expect(countResults({ ...search, source: "debate" })).resolves.toEqual({
    pageCount: 0,
    contributionCount: 40,
  });
});

it("compte un thème seul, mais pas toute la France sans critère", async () => {
  const everywhere = {
    source: "debate",
    place: undefined,
    keyword: "",
  } as const;

  await expect(countResults(everywhere)).resolves.toEqual({
    pageCount: 0,
    contributionCount: 0,
  });
  expect(countContributions).not.toHaveBeenCalled();

  await expect(countResults({ ...everywhere, theme })).resolves.toEqual({
    pageCount: 0,
    contributionCount: 40,
  });
  expect(countContributions).toHaveBeenCalledWith(undefined, "", {
    theme,
    format: undefined,
  });
});
