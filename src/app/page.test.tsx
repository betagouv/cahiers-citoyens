import { describe, expect, it, vi } from "vitest";
import { renderToHtml } from "@/test/render";
import Home from "./page";

// La carte, client et WebGL, a son propre test.
vi.mock("@/app/_components/department-map", () => ({
  DepartmentMap: () => null,
}));

vi.mock("next/server", () => ({ connection: async () => undefined }));

vi.mock("@/lib/online-departments", () => ({
  listOnlineDepartments: async () => [
    {
      code: "25",
      name: "Doubs",
      notebookCount: 2,
    },
  ],
}));

describe("Home", () => {
  it("propose la recherche, les départements en ligne et les clés de lecture", async () => {
    const html = await renderToHtml(<Home />);

    // Le titre passe à la ligne sur mobile seulement, comme sur la maquette.
    expect(html).toMatch(
      /<h1[^>]*>Rechercher <br class="md:hidden"\/>des cahiers citoyens<\/h1>/,
    );
    expect(html).toMatch(/<form[^>]*action="\/search"/);
    // La question en langage courant est masquée pour le moment.
    expect(html).not.toContain("Poser une question aux cahiers");
    expect(html).toMatch(
      /<h2[^>]*>Comment ces textes ont été transcrits<\/h2>/,
    );
    expect(html).toContain("Pas d’IA générative");
    expect(html).toContain(
      "Les cahiers sont consultables aujourd’hui dans 1 département.",
    );
    expect(html).toMatch(/href="\/search\?place=25"[^>]*>Doubs \(25\)/);
    expect(html).toContain("Pour bien lire les cahiers");
    expect(html).toMatch(/href="\/faq"/);
  });
});
