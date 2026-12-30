import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import Page, { metadata } from "./page";

const html = renderToStaticMarkup(<Page />);

it("titre la page et son fil d'Ariane", () => {
  expect(metadata).toEqual({ title: "Questions fréquentes" });
  expect(html).toContain('<h1 class="fr-mb-0">Questions fréquentes</h1>');
  expect(html).toMatch(/aria-current="page"[^>]*>Questions fréquentes</);
  expect(html).not.toContain("Page provisoire");
});

it("relie chaque thème du menu latéral à sa section", () => {
  const anchors = [
    ...html.matchAll(/<a href="#([^"]+)"[^>]*class="fr-sidemenu__link"/g),
  ].map(([, id]) => id);

  expect(anchors).toEqual([
    "cahiers-citoyens",
    "transcription",
    "donnees-personnelles",
    "reutiliser-les-textes",
  ]);
  for (const id of anchors) expect(html).toContain(`<section id="${id}"`);
  expect(html).toMatch(/href="#cahiers-citoyens"[^>]*aria-current="page"/);
});

it("range les questions en accordéons sous leur thème", () => {
  expect(html.match(/class="fr-accordions-group"/g)).toHaveLength(4);
  expect(html.match(/<h3 class="fr-accordion__title">/g)).toHaveLength(12);
  expect(html).toContain("Pourquoi les fautes ne sont-elles pas corrigées ?");
});
