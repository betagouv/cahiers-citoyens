import { describe, expect, it } from "vitest";
import { hasMasked, splitMasked } from "./masked-text";

describe("splitMasked", () => {
  it("isole les passages masqués entre crochets", () => {
    expect(splitMasked("Je m’appelle [Nom 1], j’habite [Adresse 1].")).toEqual([
      { text: "Je m’appelle ", masked: false },
      { text: "[Nom 1]", masked: true },
      { text: ", j’habite ", masked: false },
      { text: "[Adresse 1]", masked: true },
      { text: ".", masked: false },
    ]);
  });

  it("garde un masque en tête ou en fin de texte", () => {
    expect(splitMasked("[Nom 1], [Téléphone 1]")).toEqual([
      { text: "[Nom 1]", masked: true },
      { text: ", ", masked: false },
      { text: "[Téléphone 1]", masked: true },
    ]);
  });

  it("laisse les crochets qui ne masquent rien", () => {
    expect(splitMasked("Voir [illisible] et [ ].")).toEqual([
      { text: "Voir [illisible] et [ ].", masked: false },
    ]);
    expect(splitMasked("")).toEqual([]);
  });
});

describe("hasMasked", () => {
  it("dit si une transcription a un passage masqué", () => {
    expect(hasMasked("Je suis [Nom 1].")).toBe(true);
    expect(hasMasked("Voir [illisible].")).toBe(false);
    expect(hasMasked("")).toBe(false);
  });
});
