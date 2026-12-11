import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SearchOutcome } from "@/lib/search/search";
import type { RequestIntent, ThemeSearch } from "@/lib/search/theme";
import { renderToHtml } from "@/test/render";
import { SearchSection } from "./search-section";

const searchNotebooks = vi.hoisted(() =>
  vi.fn<(question: string) => Promise<SearchOutcome>>(),
);

const findPassagePages = vi.hoisted(() => vi.fn());
vi.mock("@/lib/search/passage-pages", () => ({ findPassagePages }));

vi.mock("./page-search-section", () => ({
  PageSearchSection: ({ search }: { search: { place: string } }) => (
    <p>Recherche par lieu {search.place}</p>
  ),
}));

vi.mock("@/lib/search/search", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/search/search")>()),
  searchNotebooks,
}));

const classifyRequest = vi.hoisted(() =>
  vi.fn<(question: string) => Promise<RequestIntent>>(),
);
vi.mock("@/lib/search/classify", () => ({ classifyRequest }));

const redirect = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ redirect }));

vi.mock("./theme-section", () => ({
  ThemeSection: ({ search }: { search: ThemeSearch }) => (
    <p>Thème {search.theme.include.join(", ")}</p>
  ),
}));

function render(q?: string | string[]): Promise<string> {
  return renderToHtml(<SearchSection searchParams={Promise.resolve({ q })} />);
}

beforeEach(() => {
  searchNotebooks.mockReset();
  findPassagePages.mockReset();
  redirect.mockReset();
  classifyRequest.mockReset();
  classifyRequest.mockResolvedValue({ kind: "question" });
});

describe("SearchSection", () => {
  it("sans question, montre le formulaire vide et des exemples", async () => {
    const html = await render();

    expect(searchNotebooks).not.toHaveBeenCalled();
    expect(html).toMatch(/<form[^>]*id="search-page"/);
    expect(html).toContain("Par exemple :");
  });

  it("cherche la question nettoyée, la reprend dans le champ et affiche le résultat", async () => {
    searchNotebooks.mockResolvedValue({ status: "no-results", notices: [] });

    const html = await render(["  médecin  ", "ignoré"]);

    expect(searchNotebooks).toHaveBeenCalledWith("médecin");
    expect(html).toMatch(/<input[^>]*value="médecin"/);
    expect(html).toContain("ne répond à « médecin »");
    expect(html).not.toContain("Par exemple :");
    expect(html).not.toContain("Recherche des passages");
    expect(findPassagePages).not.toHaveBeenCalled();
  });

  it("montre les pages des passages trouvés", async () => {
    const passages = [
      { id: 1, notebookId: "CC_1", page: 2, content: "Plus de médecin." },
    ];
    searchNotebooks.mockResolvedValue({
      status: "found",
      passages,
      notices: [],
    });
    findPassagePages.mockResolvedValue([
      {
        notebookId: "CC_1",
        number: 2,
        width: 1200,
        height: 1700,
        text: "Plus de médecin au village.",
        onlineVersion: null,
        notebookLabel: "Charolles (71) : cahier citoyen",
        matchedWords: ["médecin"],
      },
    ]);

    const html = await render("médecin");

    expect(findPassagePages).toHaveBeenCalledWith("médecin", passages);
    expect(html).toContain("1 page des cahiers");
    expect(html).toMatch(/Plus de <mark[^>]*>médecin<\/mark> au village\./);
  });
});

describe("SearchSection, demande d'un thème", () => {
  it("redirige vers la liste du thème, avec la demande d'origine", async () => {
    classifyRequest.mockResolvedValue({
      kind: "theme",
      theme: { include: ["santé", "soins"], exclude: ["gendarmerie"] },
    });
    redirect.mockImplementation(() => {
      throw new Error("NEXT_REDIRECT");
    });

    await render("montre la santé sauf gendarmerie");

    expect(classifyRequest).toHaveBeenCalledWith(
      "montre la santé sauf gendarmerie",
    );
    expect(redirect).toHaveBeenCalledWith(
      "/search?in=sant%C3%A9&in=soins&out=gendarmerie&q=montre+la+sant%C3%A9+sauf+gendarmerie",
    );
    expect(searchNotebooks).not.toHaveBeenCalled();
  });

  it("affiche le thème de l'URL sans redemander à Albert, avant `place`", async () => {
    const html = await renderToHtml(
      <SearchSection
        searchParams={Promise.resolve({
          in: ["santé", "soins"],
          place: "25",
          q: "la santé",
        })}
      />,
    );

    expect(classifyRequest).not.toHaveBeenCalled();
    expect(html).toContain("Thème santé, soins");
    expect(html).toMatch(/<input[^>]*value="la santé"/);
    expect(html).not.toContain("Recherche par lieu");
  });
});

describe("SearchSection, recherche par lieu et mot-clé", () => {
  it("passe la main dès que `place` est présent", async () => {
    const html = await renderToHtml(
      <SearchSection searchParams={Promise.resolve({ place: "25", q: "x" })} />,
    );

    expect(searchNotebooks).not.toHaveBeenCalled();
    expect(html).toContain("Recherche par lieu 25");
  });
});
