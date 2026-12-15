import { beforeEach, expect, it, vi } from "vitest";
import { countResults } from "@/lib/page-search/count-results";
import { listPlaceNotebooks } from "@/lib/page-search/place-notebooks";
import type { PageSearch } from "@/lib/page-search/search-params";
import { countShownResults } from "./count-shown-results";

vi.mock("@/lib/page-search/count-results", () => ({ countResults: vi.fn() }));
vi.mock("@/lib/page-search/place-notebooks", () => ({
  listPlaceNotebooks: vi.fn(),
}));

const SEARCH: PageSearch = {
  place: "45",
  keyword: "educaton",
  exact: false,
  source: "all",
  pageIndex: 3,
  notebookId: "",
  display: "single",
};
const loiret = {
  codes: { kind: "departments", codes: ["45"] },
  label: "Loiret (45)",
  displayName: "Loiret (45)",
  pageCount: 4,
} as const;
const notebook = { label: "", departmentName: null, departmentCode: null };

beforeEach(() => {
  vi.mocked(countResults).mockReset();
  vi.mocked(listPlaceNotebooks).mockReset();
});

it("additionne pages et contributions du mot cherché", async () => {
  vi.mocked(countResults).mockResolvedValue({
    pageCount: 3,
    contributionCount: 40,
  });
  const search: PageSearch = {
    ...SEARCH,
    source: "debate",
    theme: "ecological_transition",
  };

  await expect(countShownResults(loiret, search, "éducation")).resolves.toBe(
    43,
  );
  expect(countResults).toHaveBeenCalledWith({
    source: "debate",
    place: loiret.codes,
    keyword: "éducation",
    theme: "ecological_transition",
    format: undefined,
  });
});

it("reprend la liste des cahiers quand elle seule est montrée", async () => {
  vi.mocked(listPlaceNotebooks).mockResolvedValue([
    { ...notebook, id: "CC_A", pageCount: 2 },
    { ...notebook, id: "CC_B", pageCount: 5 },
  ]);

  await expect(
    countShownResults(loiret, { ...SEARCH, source: "notebooks" }, "éducation"),
  ).resolves.toBe(7);
  expect(listPlaceNotebooks).toHaveBeenCalledWith(loiret.codes, "éducation");
  expect(countResults).not.toHaveBeenCalled();
});

it("compte les pages de toute la France pour les cahiers sans lieu", async () => {
  vi.mocked(countResults).mockResolvedValue({
    pageCount: 12,
    contributionCount: 0,
  });

  await expect(
    countShownResults(
      undefined,
      { ...SEARCH, place: "", source: "notebooks" },
      "éducation",
    ),
  ).resolves.toBe(12);
});
