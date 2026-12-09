import { expect, it } from "vitest";
import { renderToHtml } from "@/test/render";
import { MaskedPassagesDialog } from "./masked-passages-dialog";

it("explique les passages masqués et renvoie au signalement de la page", async () => {
  const html = await renderToHtml(
    <MaskedPassagesDialog target={{ notebookId: "CC_A", page: 3 }} />,
  );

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
