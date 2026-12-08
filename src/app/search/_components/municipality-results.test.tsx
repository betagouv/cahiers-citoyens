import { beforeEach, describe, expect, it, vi } from "vitest";
import { listMunicipalityNotebooks } from "@/lib/page-search/municipality-notebooks";
import { findReaderPage } from "@/lib/page-search/reader-pages";
import { renderToHtml } from "@/test/render";
import { MunicipalityResults } from "./municipality-results";

vi.mock("@/lib/page-search/municipality-notebooks", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/lib/page-search/municipality-notebooks")
  >()),
  listMunicipalityNotebooks: vi.fn(),
}));
vi.mock("@/lib/page-search/reader-pages", () => ({ findReaderPage: vi.fn() }));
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
  pageIndex?: number;
  notebookId?: string;
}) {
  return renderToHtml(
    <MunicipalityResults
      place={pontarlier}
      codes={codes}
      keyword={props.keyword ?? ""}
      pageIndex={props.pageIndex ?? 1}
      notebookId={props.notebookId ?? ""}
    />,
  );
}

beforeEach(() => {
  vi.mocked(listMunicipalityNotebooks).mockReset();
  vi.mocked(listMunicipalityNotebooks).mockResolvedValue([
    notebook("CC_A", "Cahier 1", 10),
    notebook("CC_B", "Cahier 2", 14),
  ]);
  vi.mocked(findReaderPage).mockReset();
  vi.mocked(findReaderPage).mockResolvedValue(page);
});

describe("MunicipalityResults", () => {
  it("lit une page à la fois parmi toutes celles de la commune", async () => {
    const html = await render({ pageIndex: 15 });

    expect(findReaderPage).toHaveBeenCalledWith(
      { place: codes, keyword: "", notebookId: "" },
      15,
    );
    expect(html).toContain(
      '<h1 id="results-title" class="fr-h3 fr-mb-2w">24 pages à Pontarlier (25)</h1>',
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

  it("filtre sur le cahier choisi et pagine dans ses pages", async () => {
    const html = await render({ keyword: "retraite", notebookId: "CC_A" });

    expect(listMunicipalityNotebooks).toHaveBeenCalledWith(codes, "retraite");
    expect(findReaderPage).toHaveBeenCalledWith(
      { place: codes, keyword: "retraite", notebookId: "CC_A" },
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

  it("sans filtre ni pagination pour un cahier d'une page", async () => {
    vi.mocked(listMunicipalityNotebooks).mockResolvedValue([
      notebook("CC_A", "Cahier 1", 1),
      notebook("CC_B", "Cahier 2", 0),
    ]);
    vi.mocked(findReaderPage).mockResolvedValue({
      ...page,
      notebookId: "CC_X",
    });

    const html = await render({ keyword: "retraite" });

    expect(html).toContain("1 page à Pontarlier (25) contient « retraite »");
    expect(html).not.toContain("Filtrer par cahier");
    expect(html).not.toContain("fr-pagination");
    expect(html).toContain("Cahier, page 4</h2>");
  });

  it("nomme « 1 page » un cahier d'une seule page trouvée", async () => {
    vi.mocked(listMunicipalityNotebooks).mockResolvedValue([
      notebook("CC_A", "Cahier 1", 1),
      notebook("CC_B", "Cahier 2", 3),
    ]);

    const html = await render({});

    expect(html).toContain("Cahier 1 (1 page)");
  });

  it("propose de revenir au début au-delà de la dernière page", async () => {
    vi.mocked(findReaderPage).mockResolvedValue(undefined);

    const html = await render({ pageIndex: 99 });

    expect(html).toContain("Cette page de résultats n’existe pas.");
    expect(html).toContain(
      'href="/search?place=25462">Revenir à la première page',
    );
    expect(html).toMatch(/aria-current="true" title="Page 24">24</);
  });

  it("explique l'absence de pages publiées", async () => {
    vi.mocked(listMunicipalityNotebooks).mockResolvedValue([]);

    const html = await render({});

    expect(html).toContain(
      "Aucune page publiée à Pontarlier (25) pour l’instant",
    );
    expect(html).toContain("Voir l’état de publication");
    expect(findReaderPage).not.toHaveBeenCalled();
  });

  it("passe la main à `NotAWord` pour un mot absent de la commune", async () => {
    vi.mocked(listMunicipalityNotebooks).mockResolvedValue([
      notebook("CC_A", "Cahier 1", 0),
    ]);

    const html = await render({ keyword: "retr" });

    expect(html).toContain("Pas un mot : retr");
  });
});
