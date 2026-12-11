import { describe, expect, it } from "vitest";
import { renderToHtml } from "@/test/render";
import { ThemeTags } from "./theme-tags";

function decode(html: string): string {
  return html.replaceAll("&amp;", "&");
}

describe("ThemeTags", () => {
  it("chaque croix mène au même thème sans ce mot", async () => {
    const html = decode(
      await renderToHtml(
        <ThemeTags
          theme={{ include: ["santé", "soins"], exclude: ["gendarmerie"] }}
          question="la santé"
        />,
      ),
    );

    expect(html).toContain("Mots cherchés :");
    expect(html).toContain("Sauf :");
    expect(html).toMatch(
      /<a class="fr-tag fr-tag--sm fr-tag--dismiss" aria-label="Retirer santé des mots cherchés" href="\/search\?in=soins&out=gendarmerie&q=la\+sant%C3%A9">santé<\/a>/,
    );
    expect(html).toMatch(
      /aria-label="Ne plus écarter gendarmerie" href="\/search\?in=sant%C3%A9&in=soins&q=la\+sant%C3%A9">gendarmerie<\/a>/,
    );
  });

  it("le formulaire renvoie les mots actuels avec ceux saisis", async () => {
    const html = await renderToHtml(
      <ThemeTags
        theme={{ include: ["santé"], exclude: ["police"] }}
        question=""
      />,
    );

    expect(html).toContain('<input type="hidden" name="in" value="santé"/>');
    expect(html).toContain('<input type="hidden" name="out" value="police"/>');
    expect(html).not.toContain('name="q"');
    expect(html).toMatch(
      /<input class="fr-input" id="theme-add-in" name="in"\/>/,
    );
    expect(html).toMatch(
      /<input class="fr-input" id="theme-add-out" name="out"\/>/,
    );
  });

  it("sans mot cherché ni exclu, garde le mode thème et n'affiche aucun tag", async () => {
    const html = await renderToHtml(
      <ThemeTags theme={{ include: [], exclude: [] }} question="la santé" />,
    );

    expect(html).not.toContain("fr-tag");
    expect(html).toContain('<input type="hidden" name="in" value=""/>');
    expect(html).toContain('<input type="hidden" name="q" value="la santé"/>');
  });
});
