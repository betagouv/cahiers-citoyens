import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Passages } from "./passages";

function page(
  notebookId: string,
  number: number,
  text: string,
  matchedWords: string[] = [],
) {
  return {
    notebookId,
    number,
    width: 1200,
    height: 1700,
    text,
    onlineVersion: 1,
    notebookLabel: `Cahier ${notebookId}`,
    matchedWords,
  };
}

describe("Passages", () => {
  it("montre chaque page en entier, dans l'ordre, avec la carte des résultats", () => {
    const long = `Plus de médecin\nau village. ${"x".repeat(900)}`;
    const html = renderToStaticMarkup(
      <Passages
        pages={[page("CC_9", 5, long), page("CC_1", 2, "Le carburant.")]}
      />,
    );

    expect(html).toContain("2 pages des cahiers");
    expect(html).toContain("sans aucune modification");
    expect(html).toContain("Vous lisez la transcription");
    expect(html).toContain(long);
    expect(html).toContain("Cahier citoyen");
    expect(html.indexOf("Cahier CC_9, page 5")).toBeLessThan(
      html.indexOf("Cahier CC_1, page 2"),
    );
  });

  it("dit quels mots de la question ont fait remonter chaque page", () => {
    const html = renderToStaticMarkup(
      <Passages
        pages={[
          page("CC_1", 2, "Les médecins partent.", ["médecins"]),
          page("CC_2", 1, "Plus personne pour soigner."),
        ]}
      />,
    );

    expect(html).toContain("Mots de votre question sur cette page : médecins");
    expect(html).toMatch(/<mark[^>]*>médecins<\/mark>/);
    expect(html).toContain(
      "Trouvée par le sens de la question, sans mot en commun.",
    );
  });

  it("accorde le titre pour une seule page", () => {
    const html = renderToStaticMarkup(
      <Passages pages={[page("CC_1", 2, "Texte.")]} />,
    );

    expect(html).toContain("1 page des cahiers");
  });
});
