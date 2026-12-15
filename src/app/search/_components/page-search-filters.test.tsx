import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PageSearch } from "@/lib/page-search/search-params";
import { renderToHtml } from "@/test/render";
import { PageSearchSection } from "./page-search-section";
import { resolvePlaceForRequest } from "./resolve-place";

vi.mock("@/lib/page-search/searched-keyword", () => ({
  searchedKeyword: async (keyword: string, exact: boolean) =>
    keyword === "educaton" && !exact ? "éducation" : keyword,
}));
vi.mock("./resolve-place", () => ({ resolvePlaceForRequest: vi.fn() }));
vi.mock("@/lib/page-search/place-notebooks", () => ({
  listPlaceNotebooks: async () => [],
}));
vi.mock("./results", () => ({
  Results: ({ search, keyword }: { search: PageSearch; keyword: string }) => (
    <p>
      Résultats : {search.place}|{keyword}|{search.pageIndex}
    </p>
  ),
}));

const SEARCH = {
  place: "",
  keyword: "",
  exact: false,
  source: "all",
  pageIndex: 1,
  notebookId: "",
  display: "single",
} as const;

beforeEach(() => {
  vi.mocked(resolvePlaceForRequest).mockReset();
});

describe("PageSearchSection, filtres actifs", () => {
  const loire = {
    status: "found",
    place: {
      codes: { kind: "departments", codes: ["42"] },
      label: "Loire (42)",
      displayName: "Loire (42)",
      pageCount: 0,
    },
  } as const;

  it("montre les quatre critères au-dessus des résultats, le lieu par son code", async () => {
    vi.mocked(resolvePlaceForRequest).mockResolvedValue(loire);

    const html = await renderToHtml(
      <PageSearchSection
        search={{
          ...SEARCH,
          place: "loire",
          keyword: "educaton",
          source: "debate",
          theme: "state_and_public_services",
        }}
      />,
    );

    expect(html.match(/aria-label="Retirer le filtre [^"]*"/g)).toEqual([
      'aria-label="Retirer le filtre lieu : Loire (42)"',
      'aria-label="Retirer le filtre mot-clé : « educaton »"',
      'aria-label="Retirer le filtre source : Grand Débat"',
      'aria-label="Retirer le filtre thème : L’organisation de l’État et des services publics"',
    ]);
    expect(html).toContain(
      'href="/search?place=42&amp;q=educaton&amp;source=debate"',
    );
    expect(html.indexOf("Filtres actifs")).toBeLessThan(
      html.indexOf("Résultats : 42|éducation"),
    );
    expect(html).toMatch(/<select[^>]*name="theme"/);
    expect(html).not.toContain("votre sélection a été retirée");
  });

  it("dit que thème et format ont été retirés avec la source", async () => {
    vi.mocked(resolvePlaceForRequest).mockResolvedValue(loire);

    const html = await renderToHtml(
      <PageSearchSection
        search={{ ...SEARCH, place: "42", filtersRemoved: true }}
      />,
    );

    expect(html).toContain("votre sélection a été retirée");
    expect(html.match(/Retirer le filtre/g)).toHaveLength(1);
    expect(html).not.toContain("theme=");
  });
});

describe("PageSearchSection, mot-clé corrigé", () => {
  beforeEach(() => {
    vi.mocked(resolvePlaceForRequest).mockResolvedValue({ status: "none" });
  });

  it("cherche partout le mot corrigé, l'annonce, et garde la saisie dans le champ", async () => {
    const html = await renderToHtml(
      <PageSearchSection search={{ ...SEARCH, keyword: "educaton" }} />,
    );

    expect(html).toContain("Résultats pour « <strong>éducation</strong> ».");
    expect(html).toContain("Rechercher exactement « educaton » ?</a>");
    expect(html.indexOf("Résultats pour")).toBeLessThan(
      html.indexOf("Résultats : |éducation"),
    );
    expect(html).toContain("Résultats : |éducation|1");
    expect(html).toMatch(/<input[^>]*name="q"[^>]*value="educaton"/);
  });

  it("cherche la saisie telle quelle avec `exact`, sans avis", async () => {
    const html = await renderToHtml(
      <PageSearchSection
        search={{ ...SEARCH, keyword: "educaton", exact: true }}
      />,
    );

    expect(html).toContain("Résultats : |educaton|1");
    expect(html).not.toContain("Rechercher exactement");
  });
});
