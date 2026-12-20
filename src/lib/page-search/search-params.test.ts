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
      perPage: 10,
    });
    expect(parsePageSearch({ place: [" 71106 ", "25"], page: "3" })).toEqual({
      place: "71106",
      keyword: "",
      exact: false,
      source: "all",
      pageIndex: 3,
      perPage: 10,
    });
  });

  it("lit la source choisie, toutes les sources sinon", () => {
    expect(
      parsePageSearch({ place: "25462", source: [" reports ", "notebooks"] }),
    ).toMatchObject({ source: "reports" });
    expect(parsePageSearch({ place: "25462", source: "debate" })).toMatchObject(
      { source: "all" },
    );
  });

  it("lit le rang du résultat lu seul, absent pour la liste", () => {
    expect(
      parsePageSearch({ place: "", q: "retraite", result: "12" }),
    ).toMatchObject({ result: 12 });
    expect(parsePageSearch({ place: "", result: "x" })).toMatchObject({
      result: 1,
    });
    expect(parsePageSearch({ place: "" })).not.toHaveProperty("result");
  });

  it("lit le nombre de résultats par page, dix sinon", () => {
    expect(
      parsePageSearch({ place: "25462", per_page: [" 50 ", "20"] }),
    ).toMatchObject({ perPage: 50 });
    expect(parsePageSearch({ place: "25462", per_page: "1000" })).toMatchObject(
      { perPage: 10 },
    );
  });

  it("ne désactive la correction qu'avec `exact=1`", () => {
    expect(
      parsePageSearch({ place: "", q: "educaton", exact: ["1", "0"] }),
    ).toMatchObject({ keyword: "educaton", exact: true });
    expect(
      parsePageSearch({ place: "", q: "educaton", exact: "oui" }),
    ).toMatchObject({ exact: false });
  });

  it("laisse une question seule à la recherche en langage courant", () => {
    expect(parsePageSearch({ q: "médecin" })).toBeUndefined();
  });
});

describe("pageSearchHref", () => {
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
  });

  it("mène à un résultat lu seul par son rang, à la place de l'écran", () => {
    expect(
      pageSearchHref({
        place: "",
        keyword: "retraite",
        perPage: 20,
        pageIndex: 2,
        result: 23,
      }),
    ).toBe("/search?place=&q=retraite&per_page=20&result=23");
  });

  it("garde la source, sauf « Toutes les sources »", () => {
    expect(
      pageSearchHref({
        place: "25",
        keyword: "médecin",
        pageIndex: 2,
        source: "contributions",
      }),
    ).toBe("/search?place=25&q=m%C3%A9decin&source=contributions&page=2");
    expect(pageSearchHref({ place: "25", source: "all" })).toBe(
      "/search?place=25",
    );
  });

  it("garde le nombre de résultats par page, sauf dix", () => {
    expect(pageSearchHref({ place: "25", perPage: 20, pageIndex: 2 })).toBe(
      "/search?place=25&per_page=20&page=2",
    );
    expect(pageSearchHref({ place: "25", perPage: 10 })).toBe(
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

describe("hasCriteria", () => {
  it("veut un lieu ou un mot-clé", () => {
    expect(hasCriteria({ place: "", keyword: "" })).toBe(false);
    expect(hasCriteria({ place: "42", keyword: "" })).toBe(true);
    expect(hasCriteria({ place: "", keyword: "eau" })).toBe(true);
  });
});
