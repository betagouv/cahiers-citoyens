import { Children, type ReactNode, isValidElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PageSearch } from "@/lib/page-search/search-params";
import { renderToHtml } from "@/test/render";
import { PageSearchSection } from "./page-search-section";
import { parseSearchSource } from "@/lib/page-search/search-source";
import { resolvePlaceForRequest } from "./resolve-place";

vi.mock("@/lib/page-search/searched-keyword", () => ({
  searchedKeyword: async (keyword: string, exact: boolean) =>
    keyword === "educaton" && !exact ? "éducation" : keyword,
}));
vi.mock("./resolve-place", () => ({ resolvePlaceForRequest: vi.fn() }));
vi.mock("./results", () => ({
  Results: ({ search, keyword }: { search: PageSearch; keyword: string }) => (
    <p>
      Résultats : {search.place}|{keyword}|{search.pageIndex}
    </p>
  ),
}));

vi.mock("./result-detail", () => ({
  ResultDetail: ({ keyword, rank }: { keyword: string; rank: number }) => (
    <p>
      Résultat : {keyword}|{rank}
    </p>
  ),
}));

const SEARCH: PageSearch = {
  place: "",
  keyword: "",
  exact: false,
  source: "all",
  pageIndex: 1,
  perPage: 10,
};

beforeEach(() => {
  vi.mocked(resolvePlaceForRequest).mockReset();
});

describe("PageSearchSection", () => {
  it("préremplit le formulaire avec le lieu reconnu", async () => {
    vi.mocked(resolvePlaceForRequest).mockResolvedValue({
      status: "found",
      place: {
        codes: { kind: "departments", codes: ["971", "972"] },
        label: "Guadeloupe, Martinique",
        displayName: "Guadeloupe, Martinique",
        pageCount: 50,
      },
    });

    const html = await renderToHtml(
      <PageSearchSection
        search={{ ...SEARCH, place: "971,972", pageIndex: 2 }}
      />,
    );

    expect(resolvePlaceForRequest).toHaveBeenCalledWith("971,972");
    expect(html).toMatch(
      /<input[^>]*name="place"[^>]*value="Guadeloupe, Martinique"/,
    );
    expect(html).toContain("Résultats : 971,972||2");
    expect(html).toContain('aria-current="page">Guadeloupe, Martinique</a>');
  });

  it("place une commune sous le fil de son département", async () => {
    vi.mocked(resolvePlaceForRequest).mockResolvedValue({
      status: "found",
      place: {
        codes: { kind: "municipality", code: "25462" },
        label: "Pontarlier (25)",
        displayName: "Pontarlier (25300)",
        pageCount: 24,
        department: { name: "Doubs", code: "25" },
      },
    });

    const html = await renderToHtml(
      <PageSearchSection
        search={{ ...SEARCH, place: "Pontarlier (25)", pageIndex: 3 }}
      />,
    );

    expect(html).toMatch(/href="\/search\?place=25"[^>]*>Doubs \(25\)<\/a>/);
    expect(html).toContain('aria-current="page">Pontarlier (25300)</a>');
    expect(html).toContain("Résultats : 25462||3");
  });

  it("cherche un mot-clé dans toute la France, et dit sa correction", async () => {
    vi.mocked(resolvePlaceForRequest).mockResolvedValue({ status: "none" });

    const html = await renderToHtml(
      <PageSearchSection search={{ ...SEARCH, keyword: "educaton" }} />,
    );

    expect(html).toContain("Résultats : |éducation|1");
    expect(html).toContain("Résultats pour « <strong>éducation</strong> ».");
  });

  it("lit un résultat seul à la place de la liste", async () => {
    vi.mocked(resolvePlaceForRequest).mockResolvedValue({ status: "none" });

    const html = await renderToHtml(
      <PageSearchSection
        search={{ ...SEARCH, keyword: "retraite", result: 12 }}
      />,
    );

    expect(html).toContain("Résultat : retraite|12");
    expect(html).not.toContain("Résultats :");
  });

  it("invite à saisir un lieu ou un mot-clé, la source seule ne suffit pas", async () => {
    vi.mocked(resolvePlaceForRequest).mockResolvedValue({ status: "none" });

    for (const source of ["all", "reports"] as const) {
      const html = await renderToHtml(
        <PageSearchSection search={{ ...SEARCH, source }} />,
      );

      expect(html).toContain("Saisissez un lieu, un mot-clé, ou les deux");
      expect(html).toContain("Rechercher dans les cahiers</h1>");
      expect(html).not.toContain("Résultats :");
    }
  });

  it("signale un lieu inconnu et garde sa saisie", async () => {
    vi.mocked(resolvePlaceForRequest).mockResolvedValue({
      status: "unknown",
      input: "Nulle part",
    });

    const html = await renderToHtml(
      <PageSearchSection
        search={{ ...SEARCH, place: "Nulle part", keyword: "retraite" }}
      />,
    );

    expect(html).toContain("Aucun lieu ne correspond à « Nulle part »");
    expect(html).toMatch(/<input[^>]*name="place"[^>]*value="Nulle part"/);
    expect(html).not.toContain("Résultats :");
  });

  it("recrée le formulaire à chaque recherche, pour qu'il reprenne l'URL", async () => {
    vi.mocked(resolvePlaceForRequest).mockResolvedValue({ status: "none" });
    const withPlace = await formKey("04025", "impôt");

    expect(withPlace).toBeTruthy();
    expect(withPlace).not.toBe(await formKey("", "impôt"));
    expect(await formKey("", "impôt")).not.toBe(await formKey("", "retraite"));
    expect(await formKey("", "impôt")).not.toBe(
      await formKey("", "impôt", "reports"),
    );
  });
});

// Clé du formulaire rendu par la section : elle doit changer avec la recherche.
async function formKey(place: string, keyword: string, source = "all") {
  const section: unknown = await PageSearchSection({
    search: { ...SEARCH, place, keyword, source: parseSearchSource(source) },
  });
  if (!isValidElement<{ children: ReactNode }>(section)) return undefined;
  const [wrapper] = Children.toArray(section.props.children);
  if (!isValidElement<{ children: ReactNode }>(wrapper)) return undefined;
  const [form] = Children.toArray(wrapper.props.children);
  return isValidElement(form) ? form.key : undefined;
}
