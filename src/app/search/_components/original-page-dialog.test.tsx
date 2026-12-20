import { describe, expect, it } from "vitest";
import { renderToHtml } from "@/test/render";
import { OriginalPageDialog } from "./original-page-dialog";

const crumbs = [
  { label: "Doubs (25)", href: "/search?place=25&source=notebooks" },
  { label: "Cahier citoyen (1)", href: "/notebooks/CC_A?q=retraite#page-3" },
];

const page = {
  notebookId: "CC_A",
  number: 3,
  width: 1200,
  height: 1700,
  text: "Je m’appelle [Nom 1].\n\nUne petite retraite.",
  onlineVersion: 2,
};

function render(text: string) {
  return renderToHtml(
    <OriginalPageDialog
      page={{ ...page, text }}
      src="/notebooks/CC_A/pages/3?v=2"
      notebookLabel="Cahier 1"
      crumbs={crumbs}
      words={new Set(["retraite"])}
    />,
  );
}

describe("OriginalPageDialog", () => {
  it("montre la transcription à côté de la page originale", async () => {
    const html = await render(page.text);

    expect(html).toMatch(
      /<dialog[^>]*id="original-CC_A-3"[^>]*class="fr-modal original-modal"/,
    );
    expect(html).toMatch(/<h2[^>]*>Originale et transcription<\/h2>/);
    expect(html).toMatch(
      />Doubs \(25\)<\/span>.*>Cahier citoyen \(1\)<\/span>.*>Page 3<\/span><\/p>/,
    );
    expect(html).not.toContain('href="/search?place=25');
    expect(html).toMatch(
      /<button class="fr-btn--close fr-btn" title="Fermer" aria-controls="original-CC_A-3" type="button">Fermer<\/button>/,
    );
    expect(html).toMatch(
      /aria-controls="report-CC_A-3" data-fr-opened="false"[^>]*>Signaler<span class="fr-sr-only"> la page 3 du Cahier 1<\/span><\/button>/,
    );
    expect(html).toMatch(
      /Je m’appelle <span[^>]*>\[Nom 1\]<\/span>\.<\/p><p[^>]*>Une petite <mark[^>]*>retraite<\/mark>\.<\/p>/,
    );
    expect(html).toMatch(
      /Certains passages sont masqués\. <button type="button" aria-controls="masked-CC_A-3" data-fr-opened="false"[^>]*>Pourquoi \?<\/button>/,
    );
    expect(html).toContain('alt="Image numérisée de la page 3"');
    expect(html).toMatch(
      /<a href="\/notebooks\/CC_A\/pages\/3\?v=2" download="Cahier 1, page 3"[^>]*><span class="fr-sr-only">Télécharger la page originale<\/span><\/a>/,
    );
    expect(html).toContain(
      '<span class="fr-sr-only">Imprimer la page originale</span>',
    );
    expect(html).toMatch(
      /<output aria-live="polite"[^>]*><span class="fr-sr-only">Zoom : <\/span>100 %<\/output>/,
    );
  });

  it("ne parle pas de passages masqués quand la page n'en a pas", async () => {
    const html = await render("Une petite retraite.");

    expect(html).not.toContain("Certains passages sont masqués.");
    expect(html).not.toContain("Pourquoi ?");
  });

  it("dit qu'une page n'a pas de texte transcrit", async () => {
    const html = await render("");

    expect(html).toContain("Aucun texte transcrit sur cette page.");
    expect(html).toContain('alt="Image numérisée de la page 3"');
  });
});
