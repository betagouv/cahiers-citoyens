import { describe, expect, it } from "vitest";
import {
  MAX_THEME_WORDS,
  MAX_THEME_WORD_LENGTH,
  normalizeWords,
  parseIntent,
  parseThemeParams,
  themeHref,
} from "./theme";

describe("normalizeWords", () => {
  it("met en minuscules, resserre les espaces, sépare les virgules et dédoublonne", () => {
    expect(
      normalizeWords([
        " Santé ",
        "santé",
        "Déserts   médicaux",
        "soins, Hôpital",
      ]),
    ).toEqual(["santé", "déserts médicaux", "soins", "hôpital"]);
  });

  it("écarte ce qui n'est pas un mot", () => {
    expect(
      normalizeWords([
        "",
        " , ",
        "?!",
        42,
        null,
        "a".repeat(MAX_THEME_WORD_LENGTH + 1),
        "soins",
      ]),
    ).toEqual(["soins"]);
  });

  it("borne le nombre de mots", () => {
    const words = Array.from({ length: 40 }, (_, index) => `mot${index}`);

    expect(normalizeWords(words)).toEqual(words.slice(0, MAX_THEME_WORDS));
  });
});

describe("parseIntent", () => {
  it("lit un thème avec ses mots cherchés et exclus", () => {
    expect(
      parseIntent({
        mode: "theme",
        include: ["Sécurité", "police"],
        exclude: ["gendarmerie", "gendarmes"],
      }),
    ).toEqual({
      kind: "theme",
      theme: {
        include: ["sécurité", "police"],
        exclude: ["gendarmerie", "gendarmes"],
      },
    });
  });

  it("accepte un thème sans exclusion", () => {
    expect(parseIntent({ mode: "theme", include: ["santé"] })).toEqual({
      kind: "theme",
      theme: { include: ["santé"], exclude: [] },
    });
  });

  it("reste une question sans mot cherché", () => {
    expect(parseIntent({ mode: "theme", include: [], exclude: ["x"] })).toEqual(
      { kind: "question" },
    );
    expect(parseIntent({ mode: "theme", include: "santé" })).toEqual({
      kind: "question",
    });
  });

  it("reste une question pour une réponse mal formée ou une question", () => {
    expect(parseIntent(undefined)).toEqual({ kind: "question" });
    expect(parseIntent("theme")).toEqual({ kind: "question" });
    expect(parseIntent({ mode: "question", include: ["santé"] })).toEqual({
      kind: "question",
    });
  });
});

describe("themeHref et parseThemeParams", () => {
  function paramsOf(href: string) {
    const params: Record<string, string[]> = {};
    for (const [key, value] of new URL(href, "http://localhost").searchParams)
      params[key] = [...(params[key] ?? []), value];
    return params;
  }

  it("écrit le thème, la page et la demande d'origine dans l'URL", () => {
    expect(
      themeHref(
        { include: ["santé", "soins"], exclude: ["gendarmerie"] },
        2,
        "montre la santé",
      ),
    ).toBe(
      "/search?in=sant%C3%A9&in=soins&out=gendarmerie&q=montre+la+sant%C3%A9&page=2",
    );
  });

  it("relit ce qu'il a écrit", () => {
    const theme = { include: ["santé", "soins"], exclude: ["gendarmerie"] };

    expect(parseThemeParams(paramsOf(themeHref(theme, 3, "la santé")))).toEqual(
      { theme, pageIndex: 3, question: "la santé" },
    );
  });

  it("garde le mode thème quand plus aucun mot n'est cherché", () => {
    const href = themeHref({ include: [], exclude: ["x"] }, 1);

    expect(href).toBe("/search?in=&out=x");
    expect(parseThemeParams(paramsOf(href))).toEqual({
      theme: { include: [], exclude: ["x"] },
      pageIndex: 1,
      question: "",
    });
  });

  it("lit une valeur seule et ignore une URL sans `in`", () => {
    expect(parseThemeParams({ in: "Santé", out: "Police" })).toEqual({
      theme: { include: ["santé"], exclude: ["police"] },
      pageIndex: 1,
      question: "",
    });
    expect(parseThemeParams({ q: "santé", place: "" })).toBeUndefined();
  });
});
