import { beforeEach, describe, expect, it, vi } from "vitest";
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
vi.mock("./place-results", () => ({
  PlaceResults: ({ display }: { display: string }) => <p>Commune {display}</p>,
}));
vi.mock("./page-results", () => ({
  PageResults: ({ keyword }: { keyword: string }) => (
    <p>Résultats {keyword} 1</p>
  ),
}));
vi.mock("@/lib/debate-search/only-in-debate", () => ({
  onlyInDebate: async (_place: unknown, keyword: string) =>
    keyword === "revoir",
}));
vi.mock("./debate-results", () => ({
  DebateResults: ({
    keyword,
    notice,
  }: {
    keyword: string;
    notice?: string;
  }) => (
    <p>
      Débat {keyword} {notice}
    </p>
  ),
  DebatePreview: ({ keyword }: { keyword: string }) => (
    <p>Aperçu débat {keyword}</p>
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

describe("PageSearchSection, selon la source", () => {
  it("met les contributions en tête quand aucune page n'a le mot", async () => {
    vi.mocked(resolvePlaceForRequest).mockResolvedValue({
      status: "found",
      place: {
        codes: { kind: "departments", codes: ["45"] },
        label: "Loiret (45)",
        displayName: "Loiret (45)",
        pageCount: 4,
      },
    });

    const html = await renderToHtml(
      <PageSearchSection
        search={{ ...SEARCH, place: "45", keyword: "revoir" }}
      />,
    );

    expect(html).toContain(
      "Débat revoir Aucune page des cahiers publiés de Loiret (45) ne contient « revoir ».",
    );
    expect(html).not.toContain("single");
  });

  it.each([
    ["notebooks", ["Résultats retraite 1"], ["débat"]],
    ["debate", ["Débat retraite"], ["Résultats", "Aperçu"]],
  ] as const)(
    "ne cherche que dans la source %s",
    async (source, shown, hidden) => {
      vi.mocked(resolvePlaceForRequest).mockResolvedValue({ status: "none" });

      const html = await renderToHtml(
        <PageSearchSection
          search={{ ...SEARCH, keyword: "retraite", source }}
        />,
      );

      for (const text of shown) expect(html).toContain(text);
      for (const text of hidden) expect(html).not.toContain(text);
    },
  );

  it("le dit aussi sans lieu", async () => {
    vi.mocked(resolvePlaceForRequest).mockResolvedValue({ status: "none" });

    const html = await renderToHtml(
      <PageSearchSection search={{ ...SEARCH, keyword: "revoir" }} />,
    );

    expect(html).toContain(
      "Aucune page des cahiers publiés ne contient « revoir ».",
    );
  });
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
      html.indexOf("Débat éducation"),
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
      html.indexOf("Résultats éducation 1"),
    );
    expect(html).toContain("Résultats éducation 1");
    expect(html).toContain("Aperçu débat éducation");
    expect(html).toMatch(/<input[^>]*name="q"[^>]*value="educaton"/);
  });

  it("cherche la saisie telle quelle avec `exact`, sans avis", async () => {
    const html = await renderToHtml(
      <PageSearchSection
        search={{ ...SEARCH, keyword: "educaton", exact: true }}
      />,
    );

    expect(html).toContain("Résultats educaton 1");
    expect(html).toContain("Aperçu débat educaton");
    expect(html).not.toContain("Rechercher exactement");
  });
});
