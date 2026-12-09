import { describe, expect, it } from "vitest";
import { keepHiddenPages } from "./hidden-pages";

const HIDDEN_AT = new Date("2027-02-01T09:00:00Z");

describe("keepHiddenPages", () => {
  it("garde masquée une page au texte identique, avec sa date", () => {
    expect(
      keepHiddenPages(
        [{ number: 2, text: "Même texte", hiddenAt: HIDDEN_AT }],
        [
          { number: 1, text: "Autre page" },
          { number: 2, text: "Même texte" },
        ],
      ),
    ).toEqual({
      pages: [
        { number: 1, text: "Autre page", hiddenAt: null },
        { number: 2, text: "Même texte", hiddenAt: HIDDEN_AT },
      ],
      unhidden: [],
    });
  });

  it("remet en ligne et signale une page masquée dont le texte a changé", () => {
    expect(
      keepHiddenPages(
        [
          { number: 2, text: "Avant correction", hiddenAt: HIDDEN_AT },
          { number: 4, text: "Inchangé", hiddenAt: HIDDEN_AT },
        ],
        [
          { number: 2, text: "Après correction" },
          { number: 4, text: "Inchangé" },
        ],
      ),
    ).toEqual({
      pages: [
        { number: 2, text: "Après correction", hiddenAt: null },
        { number: 4, text: "Inchangé", hiddenAt: HIDDEN_AT },
      ],
      unhidden: [2],
    });
  });

  it("ne signale ni une page visible avant, ni un numéro masqué absent de la nouvelle version", () => {
    expect(
      keepHiddenPages(
        [
          { number: 1, text: "Visible avant", hiddenAt: null },
          { number: 3, text: "Supprimée", hiddenAt: HIDDEN_AT },
        ],
        [{ number: 1, text: "Seule page" }],
      ),
    ).toEqual({
      pages: [{ number: 1, text: "Seule page", hiddenAt: null }],
      unhidden: [],
    });
  });
});
