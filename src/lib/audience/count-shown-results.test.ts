import { beforeEach, expect, it, vi } from "vitest";
import { countResults } from "@/lib/page-search/count-results";
import type { PageSearch } from "@/lib/page-search/search-params";
import { countShownResults } from "./count-shown-results";

vi.mock("@/lib/page-search/count-results", () => ({ countResults: vi.fn() }));

const SEARCH: PageSearch = {
  place: "45",
  keyword: "educaton",
  exact: false,
  source: "all",
  pageIndex: 3,
  perPage: 10,
};
const loiret = {
  codes: { kind: "departments", codes: ["45"] },
  label: "Loiret (45)",
  displayName: "Loiret (45)",
  pageCount: 4,
} as const;

beforeEach(() => {
  vi.mocked(countResults).mockReset();
});

it("additionne pages, contributions et comptes rendus du mot cherché", async () => {
  vi.mocked(countResults).mockResolvedValue({
    pageCount: 3,
    contributionCount: 40,
    reportCount: 2,
  });

  await expect(
    countShownResults(loiret, { ...SEARCH, source: "reports" }, "éducation"),
  ).resolves.toBe(45);
  expect(countResults).toHaveBeenCalledWith({
    source: "reports",
    place: loiret.codes,
    keyword: "éducation",
  });
});

it("compte toute la France sans lieu", async () => {
  vi.mocked(countResults).mockResolvedValue({
    pageCount: 12,
    contributionCount: 0,
    reportCount: 0,
  });

  await expect(
    countShownResults(undefined, { ...SEARCH, place: "" }, "éducation"),
  ).resolves.toBe(12);
  expect(countResults).toHaveBeenCalledWith({
    source: "all",
    place: undefined,
    keyword: "éducation",
  });
});
