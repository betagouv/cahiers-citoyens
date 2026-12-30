import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import Page, { metadata } from "./page";

describe("L’aventure des cahiers citoyens", () => {
  const html = renderToStaticMarkup(<Page />);

  it("place la page dans la rubrique « Comprendre les cahiers »", () => {
    expect(metadata).toEqual({ title: "L’aventure des cahiers citoyens" });
    expect(html).toMatch(/href="\/understanding"[^>]*>Comprendre les cahiers</);
    expect(html).toMatch(
      /aria-current="page"[^>]*>L’aventure des cahiers citoyens</,
    );
    expect(html).toContain(">L’aventure des cahiers citoyens</h1>");
    expect(html).toContain("Mis à jour le 22 décembre 2026");
  });

  it("présente les quatre acteurs en tuiles non cliquables", () => {
    const tiles = [
      ...html.matchAll(/<h4 class="fr-tile__title[^"]*">([^<]*)</g),
    ];

    expect(tiles.map(([, title]) => title)).toEqual([
      "Collectifs citoyens",
      "DITSP",
      "Parlementaires, CESE et maire engagé",
      "Campus Condorcet et services d’archives",
    ]);
    expect(html).not.toMatch(/fr-tile__link/);
  });

  it("propose de partager la page une fois dans le navigateur", () => {
    expect(html).toContain("Partager la page");
    expect(html).toMatch(/href="#top"[^>]*>Haut de page</);
  });
});
