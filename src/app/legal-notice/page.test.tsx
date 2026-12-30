import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import LegalNotice, { metadata } from "./page";

describe("mentions légales", () => {
  const html = renderToStaticMarkup(<LegalNotice />);

  it("titre la page et la place sous l'accueil dans le fil d'Ariane", () => {
    expect(metadata).toEqual({ title: "Mentions légales" });
    expect(html).toContain('<h1 class="fr-mb-0">Mentions légales</h1>');
    expect(html).toContain("Mis à jour le 22 décembre 2026");
    expect(html).toMatch(/aria-current="page"[^>]*>Mentions légales</);
  });

  it("présente les cinq rubriques dans l'ordre de la maquette", () => {
    const titles = [
      ...html.matchAll(/<h2 class="fr-h4 fr-mb-0">([^<]+)</g),
    ].map((match) => match[1]);

    expect(titles).toEqual([
      "Éditeur du site",
      "Directeur de la publication",
      "Hébergement",
      "Propriété intellectuelle",
      "Accessibilité",
    ]);
  });

  it("renvoie vers la licence et la déclaration d'accessibilité", () => {
    expect(html).toContain(
      'href="https://github.com/etalab/licence-ouverte/blob/master/LO.md"',
    );
    expect(html).toMatch(
      /href="\/accessibility"[^>]*>déclaration d&#x27;accessibilité</,
    );
  });
});
