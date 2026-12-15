import { describe, expect, it } from "vitest";
import { pageSearchHref, parsePageSearch } from "./search-params";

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
    });
    expect(parsePageSearch({ place: [" 71106 ", "25"], page: "3" })).toEqual({
      place: "71106",
      keyword: "",
      exact: false,
      source: "all",
      pageIndex: 3,
      notebookId: "",
      display: "single",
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
