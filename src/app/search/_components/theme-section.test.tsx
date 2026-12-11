import { beforeEach, describe, expect, it, vi } from "vitest";
import { findThemePages } from "@/lib/page-search/theme-pages";
import { renderToHtml } from "@/test/render";
import { ThemeSection, themeSummary } from "./theme-section";

vi.mock("@/lib/page-search/theme-pages", () => ({ findThemePages: vi.fn() }));

const hit = {
  notebookId: "nb-1",
  number: 3,
  municipalityName: "Nontron",
  departmentCode: "24",
  excerpt: "le ⟦Médecins⟧ de garde",
};

beforeEach(() => {
  vi.mocked(findThemePages).mockReset();
});

describe("themeSummary", () => {
  it("accorde le titre au nombre de pages", () => {
    expect(themeSummary(0, "santé")).toBe(
      "Aucune page publiée ne parle de « santé »",
    );
    expect(themeSummary(1, "santé")).toBe("1 page parle de « santé »");
    expect(themeSummary(1234, "santé")).toBe(
      "1 234 pages parlent de « santé »",
    );
  });
});

describe("ThemeSection", () => {
  it("liste les pages du thème, mot trouvé surligné et repris dans le lien", async () => {
    vi.mocked(findThemePages).mockResolvedValue({ total: 45, hits: [hit] });
    const theme = { include: ["santé", "médecins"], exclude: [] };

    const html = await renderToHtml(
      <ThemeSection search={{ theme, pageIndex: 2, question: "la santé" }} />,
    );

    expect(findThemePages).toHaveBeenCalledWith(theme, 2);
    expect(html).toContain("45 pages parlent de « santé »");
    expect(html).toContain("Mots cherchés :");
    expect(html).toMatch(/<mark[^>]*>Médecins<\/mark>/);
    expect(html).toContain('href="/notebooks/nb-1?q=m%C3%A9decins#page-3"');
    expect(html).toContain("Page 2 sur 3");
    expect(html).toContain(
      'href="/search?in=sant%C3%A9&amp;in=m%C3%A9decins&amp;q=la+sant%C3%A9&amp;page=3"',
    );
  });

  it("n'affiche que le titre quand aucune page ne parle du thème", async () => {
    vi.mocked(findThemePages).mockResolvedValue({ total: 0, hits: [] });

    const html = await renderToHtml(
      <ThemeSection
        search={{
          theme: { include: ["santé"], exclude: ["médecin"] },
          pageIndex: 1,
          question: "",
        }}
      />,
    );

    expect(html).toContain("Aucune page publiée ne parle de « santé »");
    expect(html).not.toContain("<ol");
  });

  it("invite à ajouter un mot quand plus aucun n'est cherché", async () => {
    const html = await renderToHtml(
      <ThemeSection
        search={{
          theme: { include: [], exclude: [] },
          pageIndex: 1,
          question: "",
        }}
      />,
    );

    expect(findThemePages).not.toHaveBeenCalled();
    expect(html).toContain(
      "Ajoutez un mot cherché pour voir les pages qui en parlent.",
    );
  });
});
