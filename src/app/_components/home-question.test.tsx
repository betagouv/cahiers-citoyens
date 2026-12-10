import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HomeQuestion } from "./home-question";

describe("HomeQuestion", () => {
  it("envoie la question seule sur /search, sous un nom distinct du filtre", () => {
    const html = renderToStaticMarkup(<HomeQuestion />);

    expect(html).toContain("Ou posez une question");
    expect(html).toContain("sans aucune modification");
    expect(html).toMatch(/<form[^>]*action="\/search"/);
    expect(html).toMatch(
      /<form[^>]*aria-label="Poser une question aux cahiers"/,
    );
    expect(html).toMatch(/class="fr-search-bar fr-search-bar--lg"/);
    expect(html).toMatch(/<input[^>]*id="home-question-input"[^>]*name="q"/);
    expect(html).not.toContain('name="place"');
  });
});
