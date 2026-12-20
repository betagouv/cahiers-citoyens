import { expect, it } from "vitest";
import { renderToHtml } from "@/test/render";
import { MaskedPassagesDialog } from "./masked-passages-dialog";

const target = { notebookId: "CC_A", page: 3 };

it("explique les passages masqués et renvoie au signalement de la page", async () => {
  const html = await renderToHtml(
    <MaskedPassagesDialog target={target} masked />,
  );

  expect(html).toContain("Certains passages sont masqués.");
  expect(html).toMatch(
    /<button type="button"[^>]*aria-controls="masked-CC_A-3"[^>]*>Pourquoi \?<\/button>/,
  );
  expect(html).toMatch(/<dialog[^>]*id="masked-CC_A-3"/);
  expect(html).toContain(">Pourquoi certains passages sont masqués ?</h2>");
  expect(html).toContain("le Campus Condorcet les a masquées");
  expect(html).toMatch(
    /<button type="button" aria-controls="report-CC_A-3" data-fr-opened="false"[^>]*>Signalez-la<\/button>/,
  );
});

it("ne dit que la transcription d'une page sans passage masqué", async () => {
  const html = await renderToHtml(
    <MaskedPassagesDialog target={target} masked={false} />,
  );

  expect(html).toContain("Transcription de la page manuscrite.");
  expect(html).not.toContain("masqués");
  expect(html).not.toContain("<dialog");
});

it("dans la liste compacte, ne parle que des passages masqués et renvoie à la page", async () => {
  const href = "/search?place=&q=retraite&result=3";

  const masked = await renderToHtml(
    <MaskedPassagesDialog target={target} masked reportHref={href} />,
  );
  const plain = await renderToHtml(
    <MaskedPassagesDialog target={target} masked={false} reportHref={href} />,
  );

  expect(masked).not.toContain("Transcription de la page manuscrite.");
  expect(masked).toContain("Certains passages sont masqués.");
  expect(masked).toContain(
    '<a href="/search?place=&amp;q=retraite&amp;result=3">Signalez-la</a>',
  );
  expect(plain).toBe("");
});
