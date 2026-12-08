import { describe, expect, it } from "vitest";
import { renderToHtml } from "@/test/render";
import { TranscriptionSection } from "./transcription-section";

describe("TranscriptionSection", () => {
  it("explique en trois points comment les textes ont été transcrits", async () => {
    const html = await renderToHtml(<TranscriptionSection />);

    expect(html).toMatch(
      /<h2[^>]*>Comment ces textes ont été transcrits<\/h2>/,
    );
    expect(html.match(/<h3[^>]*>[^<]+<\/h3>/g)).toEqual([
      '<h3 class="fr-h6 fr-mt-2w fr-mb-1w text-xl leading-7">Les mots des habitants</h3>',
      '<h3 class="fr-h6 fr-mt-2w fr-mb-1w text-xl leading-7">Pas d’IA générative</h3>',
      '<h3 class="fr-h6 fr-mt-2w fr-mb-1w text-xl leading-7">Un travail de recherche publique</h3>',
    ]);
    expect(html.match(/class="fr-artwork block"/g)).toHaveLength(3);
  });
});
