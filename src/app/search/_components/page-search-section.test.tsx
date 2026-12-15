import { Children, type ReactNode, isValidElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PageSearch } from "@/lib/page-search/search-params";
import { renderToHtml } from "@/test/render";
import { PageSearchSection } from "./page-search-section";
import { listPlaceNotebooks } from "@/lib/page-search/place-notebooks";
import { parseSearchSource } from "@/lib/page-search/search-source";
import { resolvePlaceForRequest } from "./resolve-place";

vi.mock("@/lib/page-search/searched-keyword", () => ({
  searchedKeyword: async (keyword: string, exact: boolean) =>
    keyword === "educaton" && !exact ? "éducation" : keyword,
}));
vi.mock("./resolve-place", () => ({ resolvePlaceForRequest: vi.fn() }));
vi.mock("@/lib/page-search/place-notebooks", () => ({
  listPlaceNotebooks: vi.fn(),
}));
vi.mock("./results", () => ({
  Results: ({ search, keyword }: { search: PageSearch; keyword: string }) => (
    <p>
      Résultats : {search.place}|{keyword}|{search.pageIndex}
    </p>
  ),
}));

beforeEach(() => {
  vi.mocked(resolvePlaceForRequest).mockReset();
  vi.mocked(listPlaceNotebooks).mockReset();
});

describe("PageSearchSection", () => {
  it("préremplit le formulaire avec le lieu reconnu et ouvre ses pages dans le lecteur", async () => {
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
        search={{
          place: "971,972",
          keyword: "",
          exact: false,
          source: "all",
          pageIndex: 2,
          notebookId: "",
          display: "single",
        }}
      />,
    );

    expect(resolvePlaceForRequest).toHaveBeenCalledWith("971,972");
    expect(html).toMatch(
      /<input[^>]*name="place"[^>]*value="Guadeloupe, Martinique"/,
    );
    expect(html).toContain("Résultats : 971,972||2");
    expect(html).toContain('aria-current="page">Guadeloupe, Martinique</a>');
    expect(listPlaceNotebooks).not.toHaveBeenCalled();
  });

  const pontarlier = {
    codes: { kind: "municipality", code: "25462" },
    label: "Pontarlier (25)",
    displayName: "Pontarlier (25)",
    pageCount: 24,
  } as const;

  it("lit une commune page par page, sous le fil de son département", async () => {
    vi.mocked(resolvePlaceForRequest).mockResolvedValue({
      status: "found",
      place: pontarlier,
    });
    vi.mocked(listPlaceNotebooks).mockResolvedValue([
      {
        id: "CC_A",
        label: "Cahier 1",
        pageCount: 10,
        departmentName: "Doubs",
        departmentCode: "25",
      },
    ]);

    const html = await renderToHtml(
      <PageSearchSection
        search={{
          place: "25462",
          keyword: "",
          exact: false,
          source: "all",
          pageIndex: 3,
          notebookId: "CC_A",
          display: "continuous",
        }}
      />,
    );

    expect(listPlaceNotebooks).toHaveBeenCalledWith(pontarlier.codes, "");
    expect(html).toMatch(/href="\/search\?place=25"[^>]*>Doubs \(25\)<\/a>/);
    expect(html).toContain('aria-current="page">Pontarlier</a>');
    expect(html).toContain("Résultats : 25462||3");
    expect(html).not.toContain("<h1");
  });

  it("se passe du département quand les cahiers ne le donnent pas", async () => {
    vi.mocked(resolvePlaceForRequest).mockResolvedValue({
      status: "found",
      place: pontarlier,
    });
    for (const notebooks of [
      [],
      [
        {
          id: "CC_A",
          label: "Cahier 1",
          pageCount: 10,
          departmentName: null,
          departmentCode: null,
        },
      ],
      [
        {
          id: "CC_A",
          label: "Cahier 1",
          pageCount: 10,
          departmentName: "Doubs",
          departmentCode: null,
        },
      ],
    ]) {
      vi.mocked(listPlaceNotebooks).mockResolvedValue(notebooks);

      const html = await renderToHtml(
        <PageSearchSection
          search={{
            place: "25462",
            keyword: "",
            exact: false,
            source: "all",
            pageIndex: 1,
            notebookId: "",
            display: "single",
          }}
        />,
      );

      expect(html).not.toContain("Doubs");
    }
  });

  it("cherche un mot-clé dans toute la France", async () => {
    vi.mocked(resolvePlaceForRequest).mockResolvedValue({ status: "none" });

    const html = await renderToHtml(
      <PageSearchSection
        search={{
          place: "",
          keyword: "retraite",
          exact: false,
          source: "all",
          pageIndex: 1,
          notebookId: "",
          display: "single",
        }}
      />,
    );

    expect(html).toContain("Résultats : |retraite|1");
  });

  it("invite à saisir quelque chose quand tout est vide", async () => {
    vi.mocked(resolvePlaceForRequest).mockResolvedValue({ status: "none" });

    const html = await renderToHtml(
      <PageSearchSection
        search={{
          place: "",
          keyword: "",
          exact: false,
          source: "all",
          pageIndex: 1,
          notebookId: "",
          display: "single",
        }}
      />,
    );

    expect(html).toContain("Saisissez un lieu, un mot-clé, ou les deux");
    expect(html).toContain("Rechercher dans les cahiers</h1>");
    expect(html).not.toContain("Résultats");
  });

  it("cherche par thème ou format seuls dans le Grand Débat", async () => {
    vi.mocked(resolvePlaceForRequest).mockResolvedValue({ status: "none" });
    const search = {
      place: "",
      keyword: "",
      exact: false,
      source: "debate",
      pageIndex: 1,
      notebookId: "",
      display: "single",
    } as const;

    const byTheme = await renderToHtml(
      <PageSearchSection
        search={{ ...search, theme: "ecological_transition" }}
      />,
    );
    const sourceOnly = await renderToHtml(
      <PageSearchSection search={search} />,
    );

    expect(byTheme).toContain("Résultats : ||1");
    expect(byTheme).not.toContain("Saisissez");
    expect(sourceOnly).toContain("ou choisissez un thème ou un format");
    expect(sourceOnly).not.toContain("Résultats :");
  });

  it("signale un lieu inconnu et garde sa saisie", async () => {
    vi.mocked(resolvePlaceForRequest).mockResolvedValue({
      status: "unknown",
      input: "Nulle part",
    });

    const html = await renderToHtml(
      <PageSearchSection
        search={{
          place: "Nulle part",
          keyword: "retraite",
          exact: false,
          source: "all",
          pageIndex: 1,
          notebookId: "",
          display: "single",
        }}
      />,
    );

    expect(html).toContain("Aucun lieu ne correspond à « Nulle part »");
    expect(html).toMatch(/<input[^>]*name="place"[^>]*value="Nulle part"/);
    expect(html).not.toContain("Résultats");
  });

  it("recrée le formulaire à chaque recherche, pour qu'il reprenne l'URL", async () => {
    vi.mocked(resolvePlaceForRequest).mockResolvedValue({ status: "none" });
    const withPlace = await formKey("04025", "impôt");

    expect(withPlace).toBeTruthy();
    expect(withPlace).not.toBe(await formKey("", "impôt"));
    expect(await formKey("", "impôt")).not.toBe(await formKey("", "retraite"));
    expect(await formKey("", "impôt")).not.toBe(
      await formKey("", "impôt", "debate"),
    );
  });
});

// Clé du formulaire rendu par la section : elle doit changer avec la recherche.
async function formKey(place: string, keyword: string, source = "all") {
  const section: unknown = await PageSearchSection({
    search: {
      place,
      keyword,
      exact: false,
      source: parseSearchSource(source),
      pageIndex: 1,
      notebookId: "",
      display: "single",
    },
  });
  if (!isValidElement<{ children: ReactNode }>(section)) return undefined;
  const [wrapper] = Children.toArray(section.props.children);
  if (!isValidElement<{ children: ReactNode }>(wrapper)) return undefined;
  const [form] = Children.toArray(wrapper.props.children);
  return isValidElement(form) ? form.key : undefined;
}
