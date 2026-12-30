import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EditorialHeader } from "./editorial-header";

function render(props: Partial<Parameters<typeof EditorialHeader>[0]> = {}) {
  return renderToStaticMarkup(
    <EditorialHeader
      title="Titre de la page"
      updatedOn="1er janvier 2027"
      pictogram={<svg data-testid="picto" />}
      breadcrumbSegments={[{ label: "Rubrique", href: "/rubrique" }]}
      {...props}
    />,
  );
}

describe("EditorialHeader", () => {
  it("affiche le fil d'Ariane, le pictogramme, le titre et la date", () => {
    const html = render();

    expect(html).toMatch(/href="\/rubrique"[^>]*>Rubrique</);
    expect(html).toMatch(/aria-current="page"[^>]*>Titre de la page</);
    expect(html).toContain('data-testid="picto"');
    expect(html).toContain('<h1 class="fr-mb-0">Titre de la page</h1>');
    expect(html).toContain("Mis à jour le 1er janvier 2027");
  });

  it("centre le bloc titre par défaut, l'aligne à gauche avec start", () => {
    expect(render()).toContain("fr-col-offset-lg-2");
    expect(render({ column: "start" })).not.toContain("fr-col-offset-lg-2");
  });

  it("reprend le libellé courant du fil d'Ariane quand il diffère du titre", () => {
    expect(render({ currentPageLabel: "Libellé court" })).toMatch(
      /aria-current="page"[^>]*>Libellé court</,
    );
  });

  it("affiche le chapô sous la date, s'il y en a un", () => {
    expect(render()).not.toContain("fr-text--lead");
    expect(render({ lead: "Le chapô." })).toMatch(
      /Mis à jour le 1er janvier 2027<\/p><p class="fr-text--lead fr-mb-0">Le chapô.<\/p>/,
    );
  });
});
