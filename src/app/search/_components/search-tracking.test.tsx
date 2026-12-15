import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { countShownResults } from "@/lib/audience/count-shown-results";
import { safeKeyword } from "@/lib/audience/safe-keyword";
import type { PlaceResolution } from "@/lib/page-search/find-place";
import type { PageSearch } from "@/lib/page-search/search-params";
import { renderToHtml } from "@/test/render";
import { SearchTracking } from "./search-tracking";

vi.mock("@/lib/audience/count-shown-results", () => ({
  countShownResults: vi.fn(),
}));
vi.mock("@/lib/audience/safe-keyword", () => ({ safeKeyword: vi.fn() }));
vi.mock("./track-search", () => ({
  TrackSearch: ({ report }: { report: object }) => JSON.stringify(report),
}));

const SEARCH: PageSearch = {
  place: "42",
  keyword: "",
  exact: false,
  source: "all",
  pageIndex: 3,
  notebookId: "CC_A",
  display: "continuous",
};
const found: PlaceResolution = {
  status: "found",
  place: {
    codes: { kind: "departments", codes: ["42"] },
    label: "Loire (42)",
    displayName: "Loire (42)",
    pageCount: 4,
  },
};
const placeFilter = { action: "Lieu", name: "Département" };

async function report(
  search: Partial<PageSearch>,
  resolution: PlaceResolution = found,
  keyword = search.keyword ?? "",
): Promise<unknown> {
  const html = await renderToHtml(
    <SearchTracking
      resolution={resolution}
      search={{ ...SEARCH, ...search }}
      keyword={keyword}
    />,
  );
  return html === ""
    ? undefined
    : JSON.parse(html.replace(/&quot;/g, '"').replace(/&amp;/g, "&"));
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_MATOMO_URL", "https://stats.example/");
  vi.stubEnv("NEXT_PUBLIC_MATOMO_SITE_ID", "7");
  vi.mocked(countShownResults).mockReset().mockResolvedValue(43);
  vi.mocked(safeKeyword).mockReset().mockResolvedValue("éducation");
});

afterEach(() => vi.unstubAllEnvs());

it("décrit un mot-clé par sa forme sûre et corrigée, hors pagination", async () => {
  await expect(
    report({ keyword: "educaton" }, found, "éducation"),
  ).resolves.toEqual({
    kind: "keyword",
    key: "/search?place=42&q=educaton",
    keyword: "éducation",
    source: "all",
    resultCount: 43,
    filters: [placeFilter],
  });
  expect(safeKeyword).toHaveBeenCalledWith("éducation");
});

it("décrit une recherche sans mot-clé, avec ou sans résultat", async () => {
  const browse = { kind: "browse", key: "/search?place=42" };

  await expect(report({})).resolves.toEqual({
    ...browse,
    hasResults: true,
    filters: [placeFilter],
  });
  vi.mocked(countShownResults).mockResolvedValue(0);
  await expect(report({})).resolves.toMatchObject({
    ...browse,
    hasResults: false,
  });
  expect(safeKeyword).not.toHaveBeenCalled();
});

it("ne compte rien pour un lieu inconnu", async () => {
  await expect(
    report({ place: "gaston" }, { status: "unknown", input: "gaston" }),
  ).resolves.toMatchObject({
    kind: "unknown-place",
    hasResults: false,
    filters: [],
  });
  expect(countShownResults).not.toHaveBeenCalled();
});

it("n'ajoute rien sans critère ou sans Matomo, et ne lit pas la base", async () => {
  await expect(
    report({ place: "" }, { status: "none" }),
  ).resolves.toBeUndefined();
  vi.stubEnv("NEXT_PUBLIC_MATOMO_URL", "");
  await expect(report({ keyword: "eau" })).resolves.toBeUndefined();
  expect(countShownResults).not.toHaveBeenCalled();
});

it("laisse la page intacte quand la mesure échoue", async () => {
  const log = vi.spyOn(console, "error").mockReturnValue();
  vi.mocked(countShownResults).mockRejectedValue(new Error("base"));

  await expect(report({ keyword: "eau" })).resolves.toBeUndefined();
  expect(log).toHaveBeenCalledOnce();
  log.mockRestore();
});
