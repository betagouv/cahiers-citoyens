import { describe, expect, it } from "vitest";
import { renderToHtml } from "@/test/render";
import { ResultsHeader, searchHeading } from "./results-header";

describe("searchHeading", () => {
  it("dit le lieu, le mot-clé, ou les deux", () => {
    expect(searchHeading("Palise (25870)", "")).toBe(
      "Votre recherche : Palise (25870)",
    );
    expect(searchHeading("Palise (25870)", "eau")).toBe(
      "Votre recherche : « eau » à Palise (25870)",
    );
    expect(searchHeading(undefined, "eau")).toBe("Votre recherche : « eau »");
  });
});

describe("ResultsHeader", () => {
  it("exporte les pages du lieu avec le mot-clé saisi", async () => {
    const html = await renderToHtml(
      <ResultsHeader
        title="Votre recherche : « educaton » à Palise (25870)"
        exportedPlace="25440"
        typed={{ keyword: "educaton", exact: true }}
      />,
    );

    expect(html).toContain(
      '<h1 id="results-title" class="fr-h3 fr-mb-0">Votre recherche : « educaton » à Palise (25870)</h1>',
    );
    expect(html).toContain("Partager");
    expect(html).toContain(
      'href="/search/export?place=25440&amp;q=educaton&amp;exact=1"',
    );
  });

  it("n'exporte rien sans page à exporter", async () => {
    const html = await renderToHtml(
      <ResultsHeader
        title="Votre recherche : « eau »"
        exportedPlace=""
        typed={{ keyword: "eau", exact: false }}
      />,
    );

    expect(html).not.toContain("Exporter");
  });
});
