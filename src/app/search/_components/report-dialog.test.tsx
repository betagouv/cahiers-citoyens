import { expect, it, vi } from "vitest";
import { renderToHtml } from "@/test/render";
import { ReportDialog } from "./report-dialog";

vi.mock("@/app/report/actions", () => ({ reportPage: vi.fn() }));

it("ouvre une modale qui porte le formulaire de signalement de la page", async () => {
  const html = await renderToHtml(
    <ReportDialog
      target={{ notebookId: "CC_A", page: 3 }}
      notebookLabel="Cahier 1"
    />,
  );

  expect(html).toMatch(
    /<button type="button"[^>]*aria-controls="report-CC_A-3"[^>]*>Signaler<span class="fr-sr-only"> la page 3 du Cahier 1<\/span><\/button>/,
  );
  expect(html).toMatch(/<dialog[^>]*id="report-CC_A-3"/);
  expect(html).toContain(">Signaler une page</h2>");
  expect(html).toContain("Page signalée : Cahier 1, page 3");
  expect(html).toContain('name="reason"');
  expect(html).toContain("Envoyer le signalement");
});
