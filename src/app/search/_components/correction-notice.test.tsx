import { expect, it } from "vitest";
import { renderToHtml } from "@/test/render";
import { CorrectionNotice } from "./correction-notice";

it("dit le mot cherché et mène à la saisie exacte, depuis la première page", async () => {
  const html = await renderToHtml(
    <CorrectionNotice
      search={{
        place: "25462",
        keyword: "educaton",
        exact: false,
        source: "debate",
        theme: "ecological_transition",
        format: "online_contribution",
        pageIndex: 3,
        notebookId: "CC_A",
        display: "continuous",
      }}
      correction="éducation"
    />,
  );

  expect(html).toContain("fr-alert--info");
  expect(html).toContain("Résultats pour « <strong>éducation</strong> ».");
  expect(html).toMatch(
    /<a[^>]*href="\/search\?place=25462&amp;q=educaton&amp;exact=1&amp;source=debate&amp;theme=transition-ecologique&amp;format=contribution-libre&amp;display=continuous"[^>]*>Rechercher exactement « educaton » \?<\/a>/,
  );
});
