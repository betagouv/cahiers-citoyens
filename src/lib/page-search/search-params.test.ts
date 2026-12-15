import { describe, expect, it } from "vitest";
import { hasCriteria, pageSearchHref, parsePageSearch } from "./search-params";

describe("parsePageSearch", () => {
  it("reconnaît la recherche par lieu et mot-clé à `place`, même vide", () => {
    expect(parsePageSearch({ place: "", q: " retraite " })).toEqual({
      place: "",
      keyword: "retraite",
      exact: false,
      source: "all",
      pageIndex: 1,
      notebookId: "",
      display: "single",
      filtersRemoved: false,
    });
    expect(parsePageSearch({ place: [" 71106 ", "25"], page: "3" })).toEqual({
      place: "71106",
      keyword: "",
      exact: false,
      source: "all",
      pageIndex: 3,
      notebookId: "",
      display: "single",
      filtersRemoved: false,
    });
  });

  it("garde le cahier choisi, et ignore une valeur trop longue", () => {
    expect(
      parsePageSearch({ place: "25462", notebook: [" CC_25462_1 ", "x"] }),
    ).toMatchObject({ notebookId: "CC_25462_1" });
    expect(
      parsePageSearch({ place: "25462", notebook: "x".repeat(201) }),
    ).toMatchObject({ notebookId: "" });
  });

  it("lit la source choisie, toutes les sources sinon", () => {
    expect(
      parsePageSearch({ place: "25462", source: [" debate ", "notebooks"] }),
    ).toMatchObject({ source: "debate" });
    expect(parsePageSearch({ place: "25462", source: "x" })).toMatchObject({
      source: "all",
    });
  });

  it("lit thème et format du Grand Débat, et ignore une valeur inconnue", () => {
    expect(
      parsePageSearch({
        place: "42",
        source: "debate",
        theme: "etat-et-services-publics",
        format: "contribution-libre",
      }),
    ).toMatchObject({
      theme: "state_and_public_services",
      format: "online_contribution",
    });
    expect(
      parsePageSearch({ place: "42", source: "debate", theme: "x" }),
    ).toMatchObject({ source: "debate", theme: undefined });
  });

  it("écarte thème et format d'une autre source, et le signale", () => {
    for (const source of ["all", "notebooks"]) {
      const search = parsePageSearch({
        place: "42",
        source,
        theme: "transition-ecologique",
      });
      expect(search).toMatchObject({ source, filtersRemoved: true });
      expect(search?.theme).toBeUndefined();
    }
    expect(
      parsePageSearch({ place: "42", theme: "x", format: "" }),
    ).toMatchObject({ filtersRemoved: false });
  });

  it("ne désactive la correction qu'avec `exact=1`", () => {
    expect(
      parsePageSearch({ place: "", q: "educaton", exact: ["1", "0"] }),
    ).toMatchObject({ keyword: "educaton", exact: true });
    expect(
      parsePageSearch({ place: "", q: "educaton", exact: "oui" }),
    ).toMatchObject({ exact: false });
  });

  it("lit l'affichage des pages à la suite, une page par écran sinon", () => {
    expect(
      parsePageSearch({ place: "25462", display: ["continuous", "single"] }),
    ).toMatchObject({ display: "continuous" });
    expect(
      parsePageSearch({ place: "25462", display: "grille" }),
    ).toMatchObject({ display: "single" });
  });

  it("laisse une question seule à la recherche en langage courant", () => {
    expect(parsePageSearch({ q: "médecin" })).toBeUndefined();
  });
});

describe("pageSearchHref", () => {
  it("garde l'affichage des pages à la suite", () => {
    expect(
      pageSearchHref({
        place: "25462",
        pageIndex: 2,
        notebookId: "CC_A",
        display: "continuous",
      }),
    ).toBe("/search?place=25462&notebook=CC_A&display=continuous&page=2");
    expect(pageSearchHref({ place: "25462", display: "single" })).toBe(
      "/search?place=25462",
    );
  });

  it("construit le lien d'une page de résultats", () => {
    expect(pageSearchHref({ place: "71106", keyword: "retraite" })).toBe(
      "/search?place=71106&q=retraite",
    );
    expect(pageSearchHref({ place: "971,972", pageIndex: 2 })).toBe(
      "/search?place=971%2C972&page=2",
    );
    expect(pageSearchHref({ place: "", keyword: "impôts" })).toBe(
      "/search?place=&q=imp%C3%B4ts",
    );
    expect(
      pageSearchHref({ place: "25462", pageIndex: 3, notebookId: "CC_1" }),
    ).toBe("/search?place=25462&notebook=CC_1&page=3");
  });

  it("garde la source, sauf « Toutes les sources »", () => {
    expect(
      pageSearchHref({
        place: "25",
        keyword: "médecin",
        pageIndex: 2,
        source: "debate",
      }),
    ).toBe("/search?place=25&q=m%C3%A9decin&source=debate&page=2");
    expect(pageSearchHref({ place: "25", source: "all" })).toBe(
      "/search?place=25",
    );
  });

  it("garde le thème et le format", () => {
    expect(
      pageSearchHref({
        place: "42",
        source: "debate",
        theme: "ecological_transition",
        format: "local_meeting_report",
        pageIndex: 2,
      }),
    ).toBe(
      "/search?place=42&source=debate&theme=transition-ecologique&format=compte-rendu-de-reunion&page=2",
    );
  });

  it("garde la recherche exacte, sans objet quand le mot-clé est vide", () => {
    expect(
      pageSearchHref({
        place: "25",
        keyword: "educaton",
        exact: true,
        pageIndex: 2,
      }),
    ).toBe("/search?place=25&q=educaton&exact=1&page=2");
    expect(pageSearchHref({ place: "25", exact: true })).toBe(
      "/search?place=25",
    );
  });
});

describe("hasCriteria", () => {
  const EMPTY = { place: "", keyword: "", source: "debate" } as const;
  const theme = "ecological_transition";

  it("veut un lieu, un mot-clé, ou un filtre du Grand Débat", () => {
    expect(hasCriteria(EMPTY)).toBe(false);
    expect(hasCriteria({ ...EMPTY, place: "42" })).toBe(true);
    expect(hasCriteria({ ...EMPTY, keyword: "eau" })).toBe(true);
    expect(hasCriteria({ ...EMPTY, theme })).toBe(true);
    expect(hasCriteria({ ...EMPTY, source: "all", theme })).toBe(false);
  });
});
