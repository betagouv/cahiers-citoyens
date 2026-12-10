import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Outcome } from "./outcome";

const PAGE = {
  notebookId: "CC_1",
  number: 2,
  width: 1200,
  height: 1700,
  text: "Plus de médecin au village.",
  onlineVersion: null,
  notebookLabel: "Charolles (71) : cahier citoyen",
  matchedWords: ["médecin"],
};

describe("Outcome", () => {
  it("sans page trouvée, propose de reformuler et garde les avis", () => {
    const html = renderToStaticMarkup(
      <Outcome
        question="médecin"
        notices={["Recherche par mots seulement."]}
        pages={[]}
      />,
    );

    expect(html).toContain("Recherche par mots seulement.");
    expect(html).toContain("ne répond à « médecin »");
    expect(html).not.toContain("pages des cahiers");
  });

  it("affiche les avis puis les pages trouvées", () => {
    const html = renderToStaticMarkup(
      <Outcome
        question="médecin"
        notices={["Reclassement indisponible."]}
        pages={[PAGE]}
      />,
    );

    expect(html.indexOf("Reclassement indisponible.")).toBeLessThan(
      html.indexOf("1 page des cahiers"),
    );
    expect(html).toMatch(/Plus de <mark[^>]*>médecin<\/mark> au village\./);
  });
});
