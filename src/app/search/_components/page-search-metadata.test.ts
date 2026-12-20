import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PageSearch } from "@/lib/page-search/search-params";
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
    displayName: "Charolles (71120)",
    pageCount: 286,
  },
} as const;

const SEARCH: PageSearch = {
  place: "71106",
  keyword: "",
  exact: false,
  source: "all",
  pageIndex: 1,
  perPage: 10,
};
const noindex = { index: false, follow: true };

beforeEach(() => {
  vi.mocked(resolvePlaceForRequest).mockResolvedValue(found);
});

describe("pageSearchMetadata", () => {
  it("rend indexables les pages d'un lieu", async () => {
    await expect(pageSearchMetadata(SEARCH)).resolves.toEqual({
      title: "Cahiers de Charolles (71120)",
      description:
        "Les pages des cahiers citoyens de Charolles (71120), ouverts en mairie en 2019, transcrites et consultables.",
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

    const metadata = await pageSearchMetadata({ ...SEARCH, place: "01039" });

    expect(metadata.title).toBe(
      "Cahiers de Béon (ancienne commune, aujourd’hui Culoz-Béon)",
    );
  });

  it("n'indexe pas une recherche par mot-clé", async () => {
    const metadata = await pageSearchMetadata({
      ...SEARCH,
      keyword: "retraite",
      pageIndex: 2,
    });

    expect(metadata.title).toBe("« retraite » à Charolles (71120), page 2");
    expect(metadata.robots).toEqual(noindex);
  });

  it("titre une recherche corrigée par le mot cherché", async () => {
    const search = { ...SEARCH, keyword: "educaton" };

    const corrected = await pageSearchMetadata(search);
    const exact = await pageSearchMetadata({ ...search, exact: true });

    expect(corrected.title).toBe("« éducation » à Charolles (71120)");
    expect(corrected.description).toContain("contiennent « éducation »");
    expect(exact.title).toBe("« educaton » à Charolles (71120)");
  });

  it("n'indexe pas une seule source, des pages plus longues ni un résultat seul", async () => {
    await expect(
      pageSearchMetadata({ ...SEARCH, source: "reports" }),
    ).resolves.toMatchObject({
      title: "Cahiers de Charolles (71120)",
      robots: noindex,
    });
    await expect(
      pageSearchMetadata({ ...SEARCH, perPage: 50 }),
    ).resolves.toMatchObject({ robots: noindex });
    await expect(
      pageSearchMetadata({ ...SEARCH, result: 2 }),
    ).resolves.toMatchObject({ robots: noindex });
  });

  it("titre sans détail, hors index, quand la base ne répond pas", async () => {
    const log = vi.spyOn(console, "error").mockReturnValue();
    vi.mocked(resolvePlaceForRequest).mockRejectedValue(new Error("base"));

    await expect(pageSearchMetadata(SEARCH)).resolves.toEqual({
      title: "Rechercher",
      robots: noindex,
    });
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });

  it("n'indexe pas un lieu inconnu", async () => {
    vi.mocked(resolvePlaceForRequest).mockResolvedValue({
      status: "unknown",
      input: "zzz",
    });

    const metadata = await pageSearchMetadata({ ...SEARCH, place: "zzz" });

    expect(metadata.title).toBe("Rechercher");
    expect(metadata.robots).toEqual(noindex);
  });
});
