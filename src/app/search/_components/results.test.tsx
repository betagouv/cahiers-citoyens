import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { countResults } from "@/lib/page-search/count-results";
import type { PageSearch } from "@/lib/page-search/search-params";
import { renderToHtml } from "@/test/render";
import { Results } from "./results";

vi.mock("@/lib/page-search/count-results", () => ({ countResults: vi.fn() }));
vi.mock("./wider-searches", () => ({ WiderSearches: () => <i>Pistes</i> }));
vi.mock("./place-results", () => ({
  PlaceResults: ({
    notebookId,
    display,
    contributionCount,
    emptyHelp,
  }: {
    notebookId: string;
    display: string;
    contributionCount: number;
    emptyHelp: ReactNode;
  }) => (
    <p>
      Lieu {notebookId} {display} {contributionCount} {emptyHelp}
    </p>
  ),
}));
vi.mock("./page-results", () => ({
  PageResults: ({
    keyword,
    contributionCount,
  }: {
    keyword: string;
    contributionCount: number;
  }) => (
    <p>
      France {keyword} {contributionCount}
    </p>
  ),
}));
vi.mock("./debate-results", () => ({
  DebateResults: ({
    keyword,
    filters,
    notice,
    emptyHelp,
  }: {
    keyword: string;
    filters: object;
    notice: ReactNode;
    emptyHelp: ReactNode;
  }) => (
    <div>
      Débat {keyword} {JSON.stringify(filters)} {notice} {emptyHelp}
    </div>
  ),
  DebatePreview: ({ keyword }: { keyword: string }) => (
    <p>Aperçu débat {keyword}</p>
  ),
}));

const SEARCH: PageSearch = {
  place: "",
  keyword: "",
  exact: false,
  source: "all",
  pageIndex: 1,
  notebookId: "",
  display: "single",
};

const loiret = {
  codes: { kind: "departments", codes: ["45"] },
  label: "Loiret (45)",
  displayName: "Loiret (45)",
  pageCount: 4,
} as const;

function render(search: Partial<PageSearch>, place?: typeof loiret) {
  return renderToHtml(
    <Results
      place={place}
      search={{ ...SEARCH, ...search }}
      keyword={search.keyword ?? ""}
    />,
  );
}

beforeEach(() => {
  vi.mocked(countResults).mockReset();
  vi.mocked(countResults).mockResolvedValue({
    pageCount: 3,
    contributionCount: 40,
  });
});

it("montre les pages puis un aperçu des contributions, toutes sources", async () => {
  const html = await render({ keyword: "retraite" });

  expect(countResults).toHaveBeenCalledWith({
    source: "all",
    place: undefined,
    keyword: "retraite",
  });
  expect(html).toBe("<p>France retraite 40</p><p>Aperçu débat retraite</p>");
});

it("ouvre le lecteur d'un lieu seul, sans pistes à élargir", async () => {
  const html = await render(
    { place: "45", notebookId: "CC_A", display: "continuous" },
    loiret,
  );

  expect(countResults).not.toHaveBeenCalled();
  expect(html).toBe("<p>Lieu CC_A continuous 0 </p><p>Aperçu débat </p>");
});

it("ne montre que les cahiers, avec des pistes, dans leur source", async () => {
  const html = await render({ place: "45", source: "notebooks" }, loiret);

  expect(html).toBe("<p>Lieu  single 0 <i>Pistes</i></p>");
});

it("ne montre que les contributions filtrées du Grand Débat", async () => {
  const html = await render({
    keyword: "retraite",
    source: "debate",
    theme: "ecological_transition",
  });

  expect(countResults).not.toHaveBeenCalled();
  expect(html).toBe(
    "<div>Débat retraite {&quot;theme&quot;:&quot;ecological_transition&quot;}  <i>Pistes</i></div>",
  );
});

it("met les contributions en tête quand aucune page n'a le mot", async () => {
  vi.mocked(countResults).mockResolvedValue({
    pageCount: 0,
    contributionCount: 1443,
  });

  const inPlace = await render({ place: "45", keyword: "revoir" }, loiret);
  const everywhere = await render({ keyword: "revoir" });

  expect(inPlace).toContain("Débat revoir {}");
  expect(inPlace).toContain(
    "<p>Aucune page des cahiers publiés de Loiret (45) ne contient « revoir ».</p>",
  );
  expect(inPlace).not.toContain("ne sont pas encore en ligne");
  expect(everywhere).toContain(
    "<p>Aucune page des cahiers publiés ne contient « revoir ».</p>",
  );
});

it("dit plutôt que les cahiers du lieu ne sont pas en ligne s'il n'en a aucun", async () => {
  vi.mocked(countResults).mockResolvedValue({
    pageCount: 0,
    contributionCount: 1443,
  });

  const html = await renderToHtml(
    <Results
      place={{ ...loiret, pageCount: 0 }}
      search={{ ...SEARCH, place: "45", keyword: "revoir" }}
      keyword="revoir"
    />,
  );

  expect(html).toContain("ne sont pas encore en ligne");
  expect(html).not.toContain("Aucune page des cahiers publiés");
});

it("garde l'avis des cahiers quand le mot n'est nulle part", async () => {
  vi.mocked(countResults).mockResolvedValue({
    pageCount: 0,
    contributionCount: 0,
  });

  await expect(render({ keyword: "zzz" })).resolves.toContain("France zzz 0");
});
