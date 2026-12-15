import { beforeEach, describe, expect, it, vi } from "vitest";
import { listPlaceNotebooks } from "@/lib/page-search/place-notebooks";
import { findReaderPages } from "@/lib/page-search/reader-pages";
import type { TypedKeyword } from "@/lib/page-search/search-params";
import { renderToHtml } from "@/test/render";
import { PlaceResults } from "./place-results";
import { MAX_NOTEBOOK_TAGS } from "./results-toolbar";

vi.mock("@/lib/page-search/place-notebooks", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/lib/page-search/place-notebooks")
  >()),
  listPlaceNotebooks: vi.fn(),
}));
vi.mock("@/lib/page-search/matching-words", () => ({
  matchingWords: (keyword: string) =>
    Promise.resolve(new Set(keyword === "" ? [] : keyword.split(" "))),
}));
vi.mock("@/lib/page-search/reader-pages", () => ({
  findReaderPages: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("./not-a-word", () => ({
  NotAWord: ({ keyword }: { keyword: string }) => <p>Pas un mot : {keyword}</p>,
}));

const codes = { kind: "municipality", code: "25462" } as const;
const pontarlier = {
  codes,
  label: "Pontarlier (25)",
  displayName: "Pontarlier (25)",
  pageCount: 24,
};

function notebook(id: string, label: string, pageCount: number) {
  return {
    id,
    label,
    pageCount,
    departmentName: "Doubs",
    departmentCode: "25",
  };
}

const page = {
  notebookId: "CC_B",
  number: 4,
  width: 1200,
  height: 1700,
  text: "Il y a deux ans, on a fermé la maternité.",
  onlineVersion: 1,
};

function render(props: {
  keyword?: string;
  typed?: TypedKeyword;
  pageIndex?: number;
  notebookId?: string;
  display?: "single" | "continuous";
  source?: "all" | "notebooks";
  contributionCount?: number;
  emptyHelp?: React.ReactNode;
}) {
  return renderToHtml(
    <PlaceResults
      place={pontarlier}
      keyword={props.keyword ?? ""}
      typed={props.typed ?? { keyword: props.keyword ?? "", exact: false }}
      pageIndex={props.pageIndex ?? 1}
      notebookId={props.notebookId ?? ""}
      display={props.display ?? "single"}
      source={props.source ?? "all"}
      contributionCount={props.contributionCount}
      emptyHelp={props.emptyHelp}
    />,
  );
}

beforeEach(() => {
  vi.mocked(listPlaceNotebooks).mockReset();
  vi.mocked(listPlaceNotebooks).mockResolvedValue([
    notebook("CC_A", "Cahier 1", 10),
    notebook("CC_B", "Cahier 2", 14),
  ]);
  vi.mocked(findReaderPages).mockReset();
  vi.mocked(findReaderPages).mockResolvedValue([page]);
});

describe("PlaceResults", () => {
  it("lit une page à la fois parmi toutes celles de la commune", async () => {
    const html = await render({ pageIndex: 15 });

    expect(findReaderPages).toHaveBeenCalledWith(
      { place: codes, keyword: "", notebookId: "" },
      14,
      1,
    );
    expect(html).toContain(
      '<h1 id="results-title" class="fr-h3 fr-mb-0">24 pages à Pontarlier (25)</h1>',
    );
    expect(html).toContain(
      'aria-current="true" href="/search?place=25462">Tous les cahiers',
    );
    expect(html).toContain(
      'href="/search?place=25462&amp;notebook=CC_A">Cahier 1 (10 pages)',
    );
    expect(html).toContain(
      "Vous lisez la transcription des pages manuscrites.",
    );
    expect(html).toContain("Cahier 2, page 4</h2>");
    expect(html).toContain("Il y a deux ans, on a fermé la maternité.");
    expect(html).toContain('href="/search/export?place=25462"');
    expect(html).toContain("fr-pagination");
    expect(html).toContain('href="/search?place=25462&amp;page=24"');
    expect(html).toMatch(/aria-current="true" title="Page 15">15</);
  });

  it("affiche dix pages à la suite par écran", async () => {
    vi.mocked(findReaderPages).mockResolvedValue([
      page,
      { ...page, number: 5, text: "Une autre page." },
    ]);

    const html = await render({ pageIndex: 2, display: "continuous" });

    expect(findReaderPages).toHaveBeenCalledWith(
      { place: codes, keyword: "", notebookId: "" },
      10,
      10,
    );
    expect(html).toContain("Cahier 2, page 4</h2>");
    expect(html).toContain("Cahier 2, page 5</h2>");
    expect(html).toContain(
      'href="/search?place=25462&amp;display=continuous&amp;page=3"',
    );
    expect(html).not.toContain("continuous&amp;page=4");
    expect(html).toContain(
      'href="/search?place=25462&amp;notebook=CC_A&amp;display=continuous">Cahier 1 (10 pages)',
    );
    expect(html).toMatch(/checked="" value="continuous"/);
  });

  it("garde la source « Cahiers citoyens » dans ses liens", async () => {
    vi.mocked(findReaderPages).mockResolvedValue([page]);

    const html = await render({ source: "notebooks" });

    expect(html).toContain(
      'href="/search?place=25462&amp;source=notebooks&amp;notebook=CC_A">Cahier 1 (10 pages)',
    );
  });

  it("filtre sur le cahier choisi et pagine dans ses pages", async () => {
    const html = await render({ keyword: "retraite", notebookId: "CC_A" });

    expect(listPlaceNotebooks).toHaveBeenCalledWith(codes, "retraite");
    expect(findReaderPages).toHaveBeenCalledWith(
      { place: codes, keyword: "retraite", notebookId: "CC_A" },
      0,
      1,
    );
    expect(html).toContain(
      "24 pages à Pontarlier (25) contiennent « retraite »",
    );
    expect(html).toContain(
      'aria-current="true" href="/search?place=25462&amp;q=retraite&amp;notebook=CC_A"',
    );
    expect(html).toContain(
      'href="/search/export?place=25462&amp;q=retraite&amp;notebook=CC_A"',
    );
    expect(html).toContain(
      'href="/search?place=25462&amp;q=retraite&amp;notebook=CC_A&amp;page=10"',
    );
    expect(html).toContain(
      "Cahier, page 4</h2>".replace("Cahier,", "Cahier 2,"),
    );
  });

  it("cherche et surligne le mot corrigé, mais garde la saisie dans ses liens", async () => {
    vi.mocked(findReaderPages).mockResolvedValue([
      { ...page, text: "Pour une éducation gratuite." },
    ]);

    const html = await render({
      keyword: "éducation",
      typed: { keyword: "educaton", exact: false },
    });

    expect(listPlaceNotebooks).toHaveBeenCalledWith(codes, "éducation");
    expect(html).toContain("contiennent « éducation »");
    expect(html).toMatch(/<mark[^>]*>éducation<\/mark>/);
    expect(html).toContain('href="/notebooks/CC_B?q=%C3%A9ducation#page-4"');
    expect(html).toContain(
      'href="/search?place=25462&amp;q=educaton&amp;page=2"',
    );
    expect(html).toContain('href="/search/export?place=25462&amp;q=educaton"');
  });

  it("garde la recherche exacte dans la pagination, les cahiers et l'export", async () => {
    const html = await render({
      keyword: "educaton",
      typed: { keyword: "educaton", exact: true },
    });

    expect(html).toContain(
      'href="/search?place=25462&amp;q=educaton&amp;exact=1&amp;page=2"',
    );
    expect(html).toContain(
      'href="/search?place=25462&amp;q=educaton&amp;exact=1&amp;notebook=CC_A"',
    );
    expect(html).toContain(
      'href="/search/export?place=25462&amp;q=educaton&amp;exact=1"',
    );
  });

  it("sans filtre ni pagination pour un cahier d'une page", async () => {
    vi.mocked(listPlaceNotebooks).mockResolvedValue([
      notebook("CC_A", "Cahier 1", 1),
      notebook("CC_B", "Cahier 2", 0),
    ]);
    vi.mocked(findReaderPages).mockResolvedValue([
      { ...page, notebookId: "CC_X" },
    ]);

    const html = await render({ keyword: "retraite" });

    expect(html).toContain("1 page à Pontarlier (25) contient « retraite »");
    expect(html).not.toContain("Filtrer par cahier");
    expect(html).not.toContain("fr-pagination");
    expect(html).toContain("Cahier, page 4</h2>");
  });

  it("nomme « 1 page » un cahier d'une seule page trouvée", async () => {
    vi.mocked(listPlaceNotebooks).mockResolvedValue([
      notebook("CC_A", "Cahier 1", 1),
      notebook("CC_B", "Cahier 2", 3),
    ]);

    const html = await render({});

    expect(html).toContain("Cahier 1 (1 page)");
  });

  it("propose de revenir au début au-delà de la dernière page", async () => {
    vi.mocked(findReaderPages).mockResolvedValue([]);

    const html = await render({ pageIndex: 99 });

    expect(html).toContain("Cette page de résultats n’existe pas.");
    expect(html).toContain(
      'href="/search?place=25462">Revenir à la première page',
    );
    expect(html).toMatch(/aria-current="true" title="Page 24">24</);
  });

  it("explique l'absence de pages publiées", async () => {
    vi.mocked(listPlaceNotebooks).mockResolvedValue([]);

    const html = await render({});

    expect(html).toContain(
      "Aucune page publiée à Pontarlier (25) pour l’instant",
    );
    expect(html).toContain("ne sont pas encore en ligne");
    expect(html).not.toContain("Pistes");
    expect(findReaderPages).not.toHaveBeenCalled();
  });

  it("dit la même chose avec un mot-clé, pas que le mot est absent", async () => {
    vi.mocked(listPlaceNotebooks).mockResolvedValue([]);

    const html = await render({ keyword: "eau", emptyHelp: <p>Pistes</p> });

    expect(html).toContain(
      "Aucune page publiée à Pontarlier (25) pour l’instant</h1>",
    );
    expect(html).toContain("ne sont pas encore en ligne");
    expect(html).toContain("<p>Pistes</p>");
    expect(html).not.toContain("Pas un mot");
  });

  it("conseille des guillemets, pas un lieu, au-delà de 10 000 résultats", async () => {
    const html = await render({ keyword: "eau", contributionCount: 10_000 });

    expect(html).toMatch(
      /Plus de 10.000 résultats avec ceux du Grand Débat\. Affinez avec une expression entre guillemets\./,
    );
  });

  it("lit les pages d'un département dans le même lecteur", async () => {
    const creuse = { kind: "departments", codes: ["23"] } as const;

    const html = await renderToHtml(
      <PlaceResults
        place={{
          codes: creuse,
          label: "Creuse (23)",
          displayName: "Creuse (23)",
          pageCount: 24,
        }}
        keyword=""
        typed={{ keyword: "", exact: false }}
        pageIndex={1}
        notebookId=""
        display="single"
        source="all"
      />,
    );

    expect(findReaderPages).toHaveBeenCalledWith(
      { place: creuse, keyword: "", notebookId: "" },
      0,
      1,
    );
    expect(html).toContain("24 pages à Creuse (23)</h1>");
    expect(html).toContain('href="/search/export?place=23"');
    expect(html).toContain('href="/search?place=23&amp;page=2"');
  });

  it("ne liste pas les cahiers au-delà de `MAX_NOTEBOOK_TAGS`", async () => {
    vi.mocked(listPlaceNotebooks).mockResolvedValue(
      Array.from({ length: MAX_NOTEBOOK_TAGS + 1 }, (_, index) =>
        notebook(`CC_${index}`, `Cahier ${index + 1}`, 2),
      ),
    );

    const html = await render({});

    expect(html).not.toContain("Tous les cahiers");
    expect(html).toContain("26 pages à Pontarlier (25)");
  });

  it("passe la main à `NotAWord` pour un mot absent de la commune", async () => {
    vi.mocked(listPlaceNotebooks).mockResolvedValue([
      notebook("CC_A", "Cahier 1", 0),
    ]);

    const html = await render({ keyword: "retr" });

    expect(html).toContain("Pas un mot : retr");
  });
});
