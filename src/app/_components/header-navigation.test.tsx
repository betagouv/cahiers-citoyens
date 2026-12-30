import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { HeaderNavigation } from "./header-navigation";

const segments = vi.hoisted(() => {
  const state: { current: string[] } = { current: [] };
  return state;
});

vi.mock("next/navigation", () => ({
  useSelectedLayoutSegments: () => segments.current,
}));

function activeLinks(html: string): string[] {
  return [...html.matchAll(/<a [^>]*aria-current="page"[^>]*>([^<]*)</g)].map(
    ([, text]) => text,
  );
}

describe("HeaderNavigation", () => {
  it.each([
    [[], ["Accueil"]],
    [["understanding"], []],
    [["understanding", "story"], ["L’aventure des cahiers citoyens"]],
    [["publication"], ["Publication des cahiers"]],
    [["faq"], ["Questions fréquentes"]],
    [["search"], []],
    [["_not-found"], []],
  ])(
    "sous les segments %j, marque %j comme page courante",
    (current, active) => {
      segments.current = current;

      const html = renderToStaticMarkup(<HeaderNavigation />);

      expect(html).toMatch(/href="\/"[^>]*>Accueil</);
      expect(html).toMatch(/href="\/faq"[^>]*>Questions fréquentes</);
      expect(activeLinks(html)).toEqual(active);
    },
  );

  it("ouvre la rubrique « Comprendre les cahiers » sur ses trois pages", () => {
    segments.current = ["understanding", "transcription"];

    const html = renderToStaticMarkup(<HeaderNavigation />);

    expect(html).toMatch(
      /<button [^>]*aria-current="true"[^>]*>Comprendre les cahiers</,
    );
    expect(html).toMatch(
      /href="\/understanding\/story"[^>]*>L’aventure des cahiers citoyens</,
    );
    expect(html).toMatch(
      /href="\/understanding\/masked-passages"[^>]*>Pourquoi des passages sont masqués</,
    );
  });
});
