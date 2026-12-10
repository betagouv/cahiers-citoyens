import { describe, expect, it } from "vitest";
import { selectKey, typeaheadIndex } from "./select-keys";

const CLOSED = { open: false, activeIndex: 1 };

function open(activeIndex: number) {
  return { open: true, activeIndex };
}

describe("selectKey, liste fermée", () => {
  it("ouvre sur l'option choisie aux flèches, à Entrée et à Espace", () => {
    for (const key of ["ArrowDown", "ArrowUp", "Enter", " "]) {
      expect(selectKey(key, false, CLOSED, 3, 1)).toEqual({ state: open(1) });
    }
  });

  it("ouvre sur la première ou la dernière option à Début et Fin", () => {
    expect(selectKey("Home", false, CLOSED, 3, 1)).toEqual({ state: open(0) });
    expect(selectKey("End", false, CLOSED, 3, 1)).toEqual({ state: open(2) });
  });

  it("laisse les autres touches à leur effet natif", () => {
    expect(selectKey("Tab", false, CLOSED, 3, 1)).toBeUndefined();
    expect(selectKey("Escape", false, CLOSED, 3, 1)).toBeUndefined();
  });
});

describe("selectKey, liste ouverte", () => {
  it("parcourt les options sans boucler", () => {
    expect(selectKey("ArrowDown", false, open(1), 3, 1)).toEqual({
      state: open(2),
    });
    expect(selectKey("ArrowDown", false, open(2), 3, 1)).toEqual({
      state: open(2),
    });
    expect(selectKey("ArrowUp", false, open(0), 3, 1)).toEqual({
      state: open(0),
    });
  });

  it("saute aux extrémités et de dix options en dix", () => {
    expect(selectKey("Home", false, open(2), 3, 1)).toEqual({ state: open(0) });
    expect(selectKey("End", false, open(0), 3, 1)).toEqual({ state: open(2) });
    expect(selectKey("PageDown", false, open(0), 30, 0)).toEqual({
      state: open(10),
    });
    expect(selectKey("PageUp", false, open(5), 30, 0)).toEqual({
      state: open(0),
    });
  });

  it("choisit l'option active à Entrée, Espace et Alt+Haut", () => {
    const chosen = { state: { open: false, activeIndex: 2 }, select: true };
    expect(selectKey("Enter", false, open(2), 3, 1)).toEqual(chosen);
    expect(selectKey(" ", false, open(2), 3, 1)).toEqual(chosen);
    expect(selectKey("ArrowUp", true, open(2), 3, 1)).toEqual(chosen);
  });

  it("choisit à Tab en laissant le focus passer au champ suivant", () => {
    expect(selectKey("Tab", false, open(2), 3, 1)).toEqual({
      state: { open: false, activeIndex: 2 },
      select: true,
      native: true,
    });
  });

  it("ferme sans choisir à Échap, et ignore les autres touches", () => {
    expect(selectKey("Escape", false, open(2), 3, 1)).toEqual({
      state: { open: false, activeIndex: 2 },
    });
    expect(selectKey("a", false, open(2), 3, 1)).toBeUndefined();
  });
});

describe("typeaheadIndex", () => {
  const labels = [
    "Toutes les sources",
    "Cahiers citoyens",
    "Communes",
    "Égalité",
  ];

  it("trouve un libellé par ses premières lettres, sans accents ni majuscules", () => {
    expect(typeaheadIndex(labels, "co", 0)).toBe(2);
    expect(typeaheadIndex(labels, "e", 0)).toBe(3);
  });

  it("passe à l'option suivante quand la même lettre se répète", () => {
    expect(typeaheadIndex(labels, "c", 1)).toBe(2);
    expect(typeaheadIndex(labels, "cc", 1)).toBe(2);
    expect(typeaheadIndex(labels, "c", 2)).toBe(1);
  });

  it("ne trouve rien pour des lettres absentes", () => {
    expect(typeaheadIndex(labels, "x", 0)).toBe(-1);
  });
});
