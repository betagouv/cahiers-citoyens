import { describe, expect, it } from "vitest";
import { renderToHtml } from "@/test/render";
import { ReaderPageCard } from "./reader-page-card";

const crumbs = [
  { label: "Doubs (25)", href: "/search?place=25&source=notebooks" },
  { label: "Cahier citoyen (1)", href: "/notebooks/CC_A?q=retraite#page-3" },
];

const page = {
  notebookId: "CC_A",
  number: 3,
  width: 1200,
  height: 1700,
  text: "Une petite retraite.\nRien de plus.",
  onlineVersion: 2,
};

describe("ReaderPageCard", () => {
  it("montre le texte entier, la vignette et la source", async () => {
    const html = await renderToHtml(
      <ReaderPageCard
        page={page}
        notebookLabel="Cahier 1"
        crumbs={crumbs}
        words={new Set(["retraite"])}
      />,
    );

    expect(html).toContain(
      '<h2 id="reader-page-CC_A-3" class="fr-sr-only">Cahier 1, page 3</h2>',
    );
    expect(html).toMatch(
      /Une petite <mark[^>]*>retraite<\/mark>\.\nRien de plus\./,
    );
    expect(html).toContain('aria-labelledby="reader-page-CC_A-3"');
    expect(html).toContain("Cahier citoyen</span>");
    expect(html).toContain("Écrit en mairie");
    expect(html).toContain("Transcription de la page manuscrite.");
    expect(html).not.toContain("Certains passages sont masqués.");
    expect(html).toContain('alt="Image numérisée de la page 3"');
    expect(html).toContain('src="/notebooks/CC_A/pages/3?v=2"');
    expect(html).toMatch(
      /<a href="\/notebooks\/CC_A\/pages\/3\?v=2" class="[^"]* without-js">Voir l’original<\/a>/,
    );
    expect(html).toMatch(
      /<button type="button" aria-controls="original-CC_A-3" data-fr-opened="false" class="[^"]* with-js">Voir l’original<\/button>/,
    );
    expect(html).toMatch(
      /href="\/notebooks\/CC_A\?q=retraite#page-3"[^>]*>Cahier citoyen \(1\)<\/a>/,
    );
    expect(html).toMatch(/<strong[^>]*>Page 3<\/strong>/);
    expect(html).toMatch(/<dialog[^>]*id="original-CC_A-3"/);
    expect(html).toMatch(
      /aria-controls="report-CC_A-3"[^>]*>Signaler<span class="fr-sr-only"> la page 3 du Cahier 1<\/span><\/button>/,
    );
  });

  it("montre en gris les passages masqués, et dit pourquoi", async () => {
    const html = await renderToHtml(
      <ReaderPageCard
        page={{ ...page, text: "Je m’appelle [Nom 1], retraite." }}
        notebookLabel="Cahier 1"
        crumbs={crumbs}
        words={new Set(["retraite"])}
      />,
    );

    expect(html).toContain("Certains passages sont masqués.");
    expect(html).toMatch(
      /aria-controls="masked-CC_A-3"[^>]*>Pourquoi \?<\/button>/,
    );

    expect(html).toMatch(
      /Je m’appelle <span class="font-medium text-\[var\(--text-mention-grey\)\]">\[Nom 1\]<\/span>, <mark[^>]*>retraite<\/mark>\./,
    );
  });

  it("se passe de vignette et signale une page sans texte", async () => {
    const html = await renderToHtml(
      <ReaderPageCard
        page={{ ...page, text: "", onlineVersion: null }}
        notebookLabel="Cahier 2"
        crumbs={[]}
        words={new Set()}
      />,
    );

    expect(html).toContain("Aucun texte transcrit sur cette page.");
    expect(html).not.toContain("Pourquoi ?");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("Voir l’original");
    expect(html).not.toContain("Originale et transcription");
  });

  it("sépare les paragraphes et liste les mots d'une question", async () => {
    const html = await renderToHtml(
      <ReaderPageCard
        page={{ ...page, text: "Premier.\n\nSecond." }}
        notebookLabel="Cahier 1"
        crumbs={crumbs}
        words={new Set()}
        matchedWords={["retraite"]}
      />,
    );

    // Deux paragraphes dans la carte, les mêmes dans sa modale de lecture.
    expect(html.match(/<p class="fr-mb-0 whitespace-pre-line">/g)).toHaveLength(
      4,
    );
    expect(html).toContain("Mots de votre question sur cette page : retraite");
  });
});
