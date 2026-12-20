import { beforeEach, expect, it, vi } from "vitest";
import { countContributions } from "@/lib/debate-search/list-contributions";
import { countPages } from "@/lib/page-search/count-pages";
import type { ResolvedPlace } from "@/lib/page-search/find-place";
import type { SegmentCounts } from "@/lib/page-search/result-window";
import type { PageSearch } from "@/lib/page-search/search-params";
import { renderToHtml } from "@/test/render";
import { Results } from "./results";

vi.mock("@/lib/page-search/count-pages", () => ({ countPages: vi.fn() }));
vi.mock("@/lib/debate-search/list-contributions", () => ({
  countContributions: vi.fn(),
}));
vi.mock("./wider-searches", () => ({ WiderSearches: () => <i>Pistes</i> }));
vi.mock("./per-page-select", () => ({ PerPageSelect: () => <i>Par page</i> }));
vi.mock("./not-a-word", () => ({
  NotAWord: ({ keyword }: { keyword: string }) => <p>Pas un mot {keyword}</p>,
}));
vi.mock("./result-list", () => ({
  ResultList: ({
    counts,
    notice,
  }: {
    counts: SegmentCounts;
    notice: React.ReactNode;
  }) => (
    <div>
      Liste {JSON.stringify(counts)} {notice}
    </div>
  ),
}));

const SEARCH: PageSearch = {
  place: "",
  keyword: "",
  exact: false,
  source: "all",
  pageIndex: 1,
  perPage: 10,
};

const palise: ResolvedPlace = {
  codes: { kind: "municipality", code: "25440" },
  label: "Palise (25)",
  displayName: "Palise (25870)",
  pageCount: 9,
};

function render(search: Partial<PageSearch>, place?: ResolvedPlace) {
  return renderToHtml(
    <Results
      place={place}
      search={{ ...SEARCH, ...search }}
      keyword={search.keyword ?? ""}
    />,
  );
}

function counts(notebooks: number, contributions: number, reports: number) {
  vi.mocked(countPages).mockResolvedValue(notebooks);
  vi.mocked(countContributions).mockImplementation(
    async (_place, _keyword, source) =>
      source === "reports" ? reports : contributions,
  );
}

beforeEach(() => {
  vi.mocked(countPages).mockReset();
  vi.mocked(countContributions).mockReset();
  counts(9, 24, 1);
});

it("titre la recherche, compte chaque source et liste toutes les parts", async () => {
  const html = await render({ place: "25440" }, palise);

  expect(countPages).toHaveBeenCalledWith(palise.codes, "");
  expect(html).toContain(">Votre recherche : Palise (25870)</h1>");
  expect(html).toMatch(/href="\/search\/export\?place=25440"[^>]*>Exporter/);
  expect(html).toContain("Toutes les sources · 34</a>");
  expect(html).toContain("Cahiers citoyens · 9 pages</a>");
  expect(html).toContain("Contributions en ligne · 24</a>");
  expect(html).toContain("Comptes rendus de réunions locales · 1</a>");
  expect(html).toContain("<i>Par page</i>");
  expect(html).toContain(
    "Liste {&quot;notebooks&quot;:9,&quot;contributions&quot;:24,&quot;reports&quot;:1}",
  );
});

it("ne liste que la source choisie, les tags gardant tous leurs nombres", async () => {
  const html = await render({ place: "25440", source: "reports" }, palise);

  expect(html).toContain("Cahiers citoyens · 9 pages</a>");
  expect(html).toContain(
    "Liste {&quot;notebooks&quot;:0,&quot;contributions&quot;:0,&quot;reports&quot;:1}",
  );
});

it("invite une commune sans cahier à rejoindre un collectif, au-dessus des contributions", async () => {
  counts(0, 3, 0);

  const html = await render({ place: "25440" }, { ...palise, pageCount: 0 });

  expect(html).toMatch(
    /<button[^>]*disabled[^>]*>Cahiers citoyens · 0 page<\/button>/,
  );
  expect(html).toMatch(
    /Liste .*<h3[^>]*>Pas encore de cahier citoyen en ligne pour Palise</,
  );
  expect(html).toContain('href="/publication"');
  expect(html).not.toContain("Exporter");
});

it("titre l'encart d'une commune sans rien au niveau 2, sous le titre de la page", async () => {
  counts(0, 0, 0);

  const html = await render({ place: "25440" }, { ...palise, pageCount: 0 });

  expect(html).toMatch(
    /<\/h1>.*<h2[^>]*>Pas encore de cahier citoyen en ligne pour Palise</,
  );
  expect(html).toContain("<i>Pistes</i>");
});

it("n'exporte pas quand la source choisie écarte les cahiers", async () => {
  const html = await render(
    { place: "25440", source: "contributions" },
    palise,
  );

  expect(html).toContain("Contributions en ligne · 24</a>");
  expect(html).not.toContain("Exporter");
});

it("compte chaque part une seule fois, source par source", async () => {
  await render({ place: "25440" }, palise);

  expect(vi.mocked(countContributions).mock.calls).toEqual([
    [palise.codes, "", "contributions"],
    [palise.codes, "", "reports"],
  ]);
});

it("dit qu'un département n'a rien en ligne, et propose des pistes sans résultat", async () => {
  counts(0, 0, 0);

  const html = await render(
    { place: "45" },
    {
      codes: { kind: "departments", codes: ["45"] },
      label: "Loiret (45)",
      displayName: "Loiret (45)",
      pageCount: 0,
    },
  );

  expect(html).not.toContain("Liste");
  expect(html).not.toContain("Pas encore de cahier");
  expect(html).toContain("<i>Pistes</i>");
});

it("ne parle pas des cahiers absents quand la source les écarte", async () => {
  counts(0, 0, 0);

  const html = await render(
    { place: "25440", source: "contributions" },
    { ...palise, pageCount: 0 },
  );

  expect(html).toMatch(
    /<a[^>]*aria-current="true"[^>]*>Contributions en ligne · 0<\/a>/,
  );
  expect(html).toMatch(
    /<button[^>]*disabled[^>]*>Comptes rendus de réunions locales · 0<\/button>/,
  );
  expect(html).not.toContain("Pas encore de cahier");
  expect(html).toContain("<i>Pistes</i>");
});

it("passe à `NotAWord` un mot absent des pages d'un lieu qui en a", async () => {
  counts(0, 0, 0);

  const html = await render({ place: "25440", keyword: "zzz" }, palise);

  expect(html).toBe("<p>Pas un mot zzz</p>");
});

it("cherche un mot-clé partout, sans export", async () => {
  const html = await render({ keyword: "retraite" });

  expect(countPages).toHaveBeenCalledWith(undefined, "retraite");
  expect(html).toContain(">Votre recherche : « retraite »</h1>");
  expect(html).not.toContain("Exporter");
});
