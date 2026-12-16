import { beforeEach, describe, expect, it, vi } from "vitest";
import { pageSearchMetadata } from "./page-search-metadata";
import { resolvePlaceForRequest } from "./resolve-place";

vi.mock("@/lib/page-search/searched-keyword", () => ({
  searchedKeyword: async (keyword: string, exact: boolean) =>
    keyword === "educaton" && !exact ? "éducation" : keyword,
}));
vi.mock("./resolve-place", () => ({ resolvePlaceForRequest: vi.fn() }));

const found = {
  status: "found",
  place: {
    codes: { kind: "municipality", code: "71106" },
    label: "Charolles (71)",
    displayName: "Charolles (71)",
    pageCount: 286,
  },
} as const;

beforeEach(() => {
  vi.mocked(resolvePlaceForRequest).mockResolvedValue(found);
});

describe("pageSearchMetadata", () => {
  it("rend indexables les pages d'un lieu", async () => {
    await expect(
      pageSearchMetadata({
        place: "71106",
        keyword: "",
        exact: false,
        source: "all",
        pageIndex: 1,
        notebookId: "",
        display: "single",
      }),
    ).resolves.toEqual({
      title: "Cahiers de Charolles (71)",
      description:
        "Les pages des cahiers citoyens de Charolles (71), ouverts en mairie en 2019, transcrites et consultables.",
      robots: undefined,
    });
  });

  it("titre une ancienne commune par son nom de 2019 et sa commune actuelle", async () => {
    vi.mocked(resolvePlaceForRequest).mockResolvedValueOnce({
      status: "found",
      place: {
        codes: { kind: "municipality", code: "01039" },
        label: "Béon (01)",
        displayName: "Béon (ancienne commune, aujourd’hui Culoz-Béon)",
        pageCount: 3,
      },
    });

    const metadata = await pageSearchMetadata({
      place: "01039",
      keyword: "",
      exact: false,
      source: "all",
      pageIndex: 1,
      notebookId: "",
      display: "single",
    });

    expect(metadata.title).toBe(
      "Cahiers de Béon (ancienne commune, aujourd’hui Culoz-Béon)",
    );
  });

  it("n'indexe pas une recherche par mot-clé", async () => {
    const metadata = await pageSearchMetadata({
      place: "71106",
      keyword: "retraite",
      exact: false,
      source: "all",
      pageIndex: 2,
      notebookId: "",
      display: "single",
    });

    expect(metadata.title).toBe("« retraite » à Charolles (71), page 2");
    expect(metadata.robots).toEqual({ index: false, follow: true });
  });

  it("titre une recherche corrigée par le mot cherché", async () => {
    const search = {
      place: "71106",
      keyword: "educaton",
      source: "all",
      pageIndex: 1,
      notebookId: "",
      display: "single",
    } as const;

    const corrected = await pageSearchMetadata({ ...search, exact: false });
    const exact = await pageSearchMetadata({ ...search, exact: true });

    expect(corrected.title).toBe("« éducation » à Charolles (71)");
    expect(corrected.description).toContain("contiennent « éducation »");
    expect(exact.title).toBe("« educaton » à Charolles (71)");
  });

  it("n'indexe pas les pages d'un seul cahier de la commune", async () => {
    const metadata = await pageSearchMetadata({
      place: "71106",
      keyword: "",
      exact: false,
      source: "all",
      pageIndex: 1,
      notebookId: "CC_A",
      display: "single",
    });

    expect(metadata.robots).toEqual({ index: false, follow: true });
  });

  it("n'indexe pas les pages affichées à la suite", async () => {
    const metadata = await pageSearchMetadata({
      place: "71106",
      keyword: "",
      exact: false,
      source: "all",
      pageIndex: 1,
      notebookId: "",
      display: "continuous",
    });

    expect(metadata.robots).toEqual({ index: false, follow: true });
  });

  it("titre et n'indexe pas des contributions filtrées", async () => {
    const search = {
      place: "71106",
      keyword: "",
      exact: false,
      source: "debate",
      pageIndex: 1,
      notebookId: "",
      display: "single",
    } as const;
    const noindex = { index: false, follow: true };

    await expect(pageSearchMetadata(search)).resolves.toEqual({
      title: "Grand Débat à Charolles (71)",
      description:
        "Les contributions au Grand Débat national de 2019 à Charolles (71).",
      robots: undefined,
    });
    await expect(
      pageSearchMetadata({ ...search, theme: "ecological_transition" }),
    ).resolves.toMatchObject({
      title:
        "Grand Débat à Charolles (71), thème «\u00a0La transition écologique\u00a0»",
      robots: noindex,
    });
    await expect(
      pageSearchMetadata({ ...search, format: "online_contribution" }),
    ).resolves.toMatchObject({ robots: noindex });
    await expect(
      pageSearchMetadata({ ...search, source: "all", filtersRemoved: true }),
    ).resolves.toMatchObject({
      title: "Cahiers de Charolles (71)",
      robots: noindex,
    });
  });

  it("titre sans détail, hors index, quand la base ne répond pas", async () => {
    const log = vi.spyOn(console, "error").mockReturnValue();
    vi.mocked(resolvePlaceForRequest).mockRejectedValue(new Error("base"));

    await expect(
      pageSearchMetadata({
        place: "71106",
        keyword: "",
        exact: false,
        source: "all",
        pageIndex: 1,
        notebookId: "",
        display: "single",
      }),
    ).resolves.toEqual({
      title: "Rechercher",
      robots: { index: false, follow: true },
    });
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });

  it("n'indexe pas un lieu inconnu", async () => {
    vi.mocked(resolvePlaceForRequest).mockResolvedValue({
      status: "unknown",
      input: "zzz",
    });

    const metadata = await pageSearchMetadata({
      place: "zzz",
      keyword: "",
      exact: false,
      source: "all",
      pageIndex: 1,
      notebookId: "",
      display: "single",
    });

    expect(metadata.title).toBe("Rechercher");
    expect(metadata.robots).toEqual({ index: false, follow: true });
  });
});
