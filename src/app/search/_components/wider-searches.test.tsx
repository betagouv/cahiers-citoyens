import { beforeEach, describe, expect, it, vi } from "vitest";
import { countResults } from "@/lib/page-search/count-results";
import type { ResolvedPlace } from "@/lib/page-search/find-place";
import type { PageSearch } from "@/lib/page-search/search-params";
import { renderToHtml } from "@/test/render";
import { WiderSearches } from "./wider-searches";

vi.mock("@/lib/page-search/searched-keyword", () => ({
  searchedKeyword: async (keyword: string) =>
    keyword === "educaton" ? "éducation" : keyword,
}));
vi.mock("@/lib/page-search/count-results", () => ({ countResults: vi.fn() }));

const SEARCH: PageSearch = {
  place: "42",
  keyword: "eau",
  exact: false,
  source: "contributions",
  pageIndex: 1,
  perPage: 10,
};

const loire: ResolvedPlace = {
  codes: { kind: "departments", codes: ["42"] },
  label: "Loire (42)",
  displayName: "Loire (42)",
  pageCount: 0,
};

function render(search: Partial<PageSearch>, place?: ResolvedPlace) {
  return renderToHtml(
    <WiderSearches search={{ ...SEARCH, ...search }} place={place} />,
  );
}

beforeEach(() => {
  vi.mocked(countResults).mockReset();
  vi.mocked(countResults).mockResolvedValue({
    pageCount: 0,
    contributionCount: 0,
    reportCount: 0,
  });
});

describe("WiderSearches", () => {
  it("ne propose que les pistes qui trouvent quelque chose, avec leur nombre", async () => {
    vi.mocked(countResults).mockImplementation(async ({ source, place }) => ({
      pageCount: source === "all" ? 2 : 0,
      contributionCount: place === undefined ? 1 : 0,
      reportCount: 0,
    }));

    const html = await render({}, loire);

    expect(html).toContain("Aucun résultat pour cette recherche. Essayez :");
    expect(html.match(/<li>.*?<\/li>/g)).toEqual([
      '<li><a href="/search?place=&amp;q=eau&amp;source=contributions">Chercher dans toute la France</a> (1 contribution)</li>',
      '<li><a href="/search?place=42&amp;q=eau">Chercher dans toutes les sources</a> (2 pages)</li>',
    ]);
  });

  it("compte sans guillemets le mot que cherchera la piste, corrigé", async () => {
    vi.mocked(countResults).mockImplementation(async ({ keyword }) => ({
      pageCount: keyword === "éducation" ? 3 : 0,
      contributionCount: keyword === "éducation" ? 5 : 0,
      reportCount: keyword === "éducation" ? 1 : 0,
    }));

    const html = await render({ place: "", keyword: '"educaton"' });

    expect(html).toContain(
      '<a href="/search?place=&amp;q=educaton&amp;source=contributions">Chercher sans les guillemets</a> (3 pages, 5 contributions et 1 compte rendu)',
    );
  });

  it("garde une piste dont le compte échoue, sans nombre", async () => {
    const log = vi.spyOn(console, "error").mockReturnValue();
    vi.mocked(countResults).mockRejectedValue(new Error("délai dépassé"));

    const html = await render({ place: "" });

    expect(html).toContain("Chercher dans toutes les sources</a></li>");
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it("sans piste utile, conseille un autre mot ou d'autres critères", async () => {
    expect(await render({ place: "" })).toBe(
      "<p>Aucun résultat pour cette recherche. Essayez un autre mot-clé, ou vérifiez son orthographe.</p>",
    );
    expect(await render({ keyword: "" }, loire)).toBe(
      "<p>Aucun résultat pour cette recherche. Essayez d’autres critères.</p>",
    );
  });

  it("ne répète pas la piste des pages du lieu, déjà montrées dessous", async () => {
    vi.mocked(countResults).mockResolvedValue({
      pageCount: 4,
      contributionCount: 0,
      reportCount: 0,
    });

    const html = await render(
      { source: "notebooks" },
      { ...loire, pageCount: 4 },
    );

    expect(html).toContain("Chercher dans toute la France");
    expect(html).not.toContain("Retirer le mot-clé");
  });

  it("ne parle pas de résultat absent quand le lieu n'a rien en ligne", async () => {
    expect(await render({ source: "notebooks" }, loire)).toBe("");

    vi.mocked(countResults).mockResolvedValue({
      pageCount: 0,
      contributionCount: 9,
      reportCount: 0,
    });
    const html = await render({ source: "notebooks" }, loire);

    expect(html).toContain("Vous pouvez aussi :");
    expect(html).not.toContain("Aucun résultat");
  });
});
