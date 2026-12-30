import { describe, expect, it } from "vitest";
import { renderToHtml } from "@/test/render";
import { EditorialHeader } from "./editorial-header";

describe("EditorialHeader", () => {
  it("centre le titre et reprend le titre en fin de fil d'Ariane", async () => {
    const html = await renderToHtml(
      <EditorialHeader
        title="L’histoire"
        updatedOn="1er janvier 2027"
        pictogram={null}
        breadcrumbSegments={[{ label: "Comprendre", href: "/understanding" }]}
      />,
    );

    expect(html).toContain("fr-col-offset-lg-2");
    expect(html).toMatch(/href="\/understanding"[^>]*>Comprendre</);
    expect(html).toMatch(/aria-current="page"[^>]*>L’histoire</);
    expect(html).toContain("Mis à jour le 1er janvier 2027");
  });

  it("aligne le titre à gauche et nomme autrement la page dans le fil", async () => {
    const html = await renderToHtml(
      <EditorialHeader
        title="Publication"
        currentPageLabel="Les communes en ligne"
        column="start"
        updatedOn="1er janvier 2027"
        pictogram={null}
        breadcrumbSegments={[]}
      />,
    );

    expect(html).not.toContain("fr-col-offset-lg-2");
    expect(html).toMatch(/aria-current="page"[^>]*>Les communes en ligne</);
    expect(html).toContain("Publication</h1>");
  });

  it("affiche le chapô sous la date, s'il y en a un", async () => {
    const html = await renderToHtml(
      <EditorialHeader
        title="Questions"
        lead="Le chapô."
        updatedOn="1er janvier 2027"
        pictogram={null}
        breadcrumbSegments={[]}
      />,
    );

    expect(html).toMatch(
      /Mis à jour le 1er janvier 2027<\/p><p class="fr-text--lead fr-mb-0">Le chapô.<\/p>/,
    );
  });
});
