import { describe, expect, it } from "vitest";
import { containsAnyWord, splitKeyword } from "./keyword-match";

describe("splitKeyword", () => {
  it("surligne chaque occurrence du mot entier, quelle que soit la casse", () => {
    expect(
      splitKeyword("Impôt juste, l'impôt et les impôts.", new Set(["impôt"])),
    ).toEqual([
      { text: "Impôt", highlighted: true },
      { text: " juste, l'", highlighted: false },
      { text: "impôt", highlighted: true },
      { text: " et les impôts.", highlighted: false },
    ]);
  });

  it("ne surligne que les formes données, sans replier les accents", () => {
    expect(splitKeyword("l'impôt", new Set(["impot"]))).toEqual([
      { text: "l'impôt", highlighted: false },
    ]);
  });

  it("surligne chacun des mots du mot-clé", () => {
    expect(
      splitKeyword("retraite et impôt", new Set(["impôt", "retraite"])),
    ).toEqual([
      { text: "retraite", highlighted: true },
      { text: " et ", highlighted: false },
      { text: "impôt", highlighted: true },
    ]);
  });

  it("rend le texte entier sans mot-clé, et rien pour un texte vide", () => {
    expect(splitKeyword("Bonjour", new Set())).toEqual([
      { text: "Bonjour", highlighted: false },
    ]);
    expect(splitKeyword("", new Set())).toEqual([]);
    expect(splitKeyword("", new Set(["impôt"]))).toEqual([]);
  });
});

describe("containsAnyWord", () => {
  it("dit si le texte contient l'un des mots", () => {
    const words = new Set(["impôt"]);
    expect(containsAnyWord("Un impôt.", words)).toBe(true);
    expect(containsAnyWord("Des impôts.", words)).toBe(false);
  });
});
