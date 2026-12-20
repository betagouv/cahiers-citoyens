import { beforeEach, expect, it, vi } from "vitest";
import {
  type DebateHit,
  listContributions,
} from "@/lib/debate-search/list-contributions";
import { findSharedPostalCodes } from "@/lib/debate-search/shared-postal-codes";
import { matchingWords } from "@/lib/page-search/matching-words";
import {
  type ListedPage,
  findReaderPages,
} from "@/lib/page-search/reader-pages";
import type { PageSearch } from "@/lib/page-search/search-params";
import { renderToHtml } from "@/test/render";
import { ResultList } from "./result-list";

vi.mock("@/lib/page-search/reader-pages", () => ({ findReaderPages: vi.fn() }));
vi.mock("@/lib/debate-search/list-contributions", () => ({
  listContributions: vi.fn(),
}));
vi.mock("@/lib/debate-search/shared-postal-codes", () => ({
  findSharedPostalCodes: vi.fn(),
}));
vi.mock("@/lib/page-search/matching-words", () => ({
  matchingWords: vi.fn(),
}));

const palise = { kind: "municipality", code: "25440" } as const;

const SEARCH: PageSearch = {
  place: "25440",
  keyword: "",
  exact: false,
  source: "all",
  pageIndex: 1,
  perPage: 10,
};

const page: ListedPage = {
  notebookId: "CC_A",
  number: 1,
  width: 1200,
  height: 1700,
  text: "Une page.",
  onlineVersion: null,
  departmentName: "Doubs",
  departmentCode: "25",
  municipalityName: "Palise",
  inseeCode: "25440",
  postalCode: "25870",
  notebookRank: 1,
};

const hit: DebateHit = {
  id: "c1",
  reference: "1-2003",
  formKind: "online_contribution",
  themes: ["democracy_and_citizenship"],
  authorType: "citizen",
  postalCode: "25870",
  departmentCode: "25",
  departmentName: "Doubs",
  createdAt: new Date("2019-01-13T10:00:00Z"),
  meetingDate: null,
  answers: [
    {
      question: "Que faudrait-il faire ?",
      text: "Plus de retraite.",
      choices: [],
    },
    { question: "Quels impôts baisser ?", text: null, choices: ["CSG", "TVA"] },
    { question: "Pourquoi ?", text: "Parce que.", choices: [] },
  ],
};

const report: DebateHit = {
  ...hit,
  id: "c2",
  formKind: "local_meeting_report",
  themes: ["democracy_and_citizenship", "ecological_transition"],
  postalCode: "25000",
  meetingDate: "2019-02-25",
  answers: [],
};

function render(
  search: Partial<PageSearch>,
  counts = { notebooks: 1, contributions: 1, reports: 1 },
) {
  return renderToHtml(
    <ResultList
      place={palise}
      search={{ ...SEARCH, ...search }}
      keyword={search.keyword ?? ""}
      counts={counts}
      notice={<p>Encart</p>}
    />,
  );
}

beforeEach(() => {
  vi.mocked(findReaderPages).mockReset().mockResolvedValue([page]);
  vi.mocked(listContributions)
    .mockReset()
    .mockImplementation(async (_place, _keyword, { source }) =>
      source === "reports" ? [report] : [hit],
    );
  vi.mocked(findSharedPostalCodes)
    .mockReset()
    .mockResolvedValue([
      {
        postalCode: "25870",
        municipalities: ["Geneuille", "Les Auxons", "Palise"],
      },
    ]);
  vi.mocked(matchingWords)
    .mockReset()
    .mockResolvedValue(new Set(["retraite"]));
});

it("montre pages, contributions puis comptes rendus, sous leur nombre, en liste compacte avec un mot-clé", async () => {
  const html = await render({ keyword: "retraite" });

  expect(findReaderPages).toHaveBeenCalledWith(
    { place: palise, keyword: "retraite" },
    0,
    1,
  );
  expect(listContributions).toHaveBeenCalledWith(palise, "retraite", {
    source: "contributions",
    offset: 0,
    limit: 1,
  });
  expect(html).toContain(">3 résultats</h2>");
  expect(html).toMatch(/aria-controls="results-order"[^>]*>En savoir plus</);
  expect(html).toContain("<p>Encart</p>");
  const order = [
    'href="/search?place=25440&amp;q=retraite&amp;result=1">Page 1 · Palise (25870)<',
    'href="/search?place=25440&amp;q=retraite&amp;result=2">n° 1-2003 · ',
    'href="/search?place=25440&amp;q=retraite&amp;result=3">Réunion du 25 février 2019 · Code postal 25000<',
  ].map((text) => html.indexOf(text));
  expect(order).toEqual([...order].sort((a, b) => a - b));
  expect(order).not.toContain(-1);
  expect(html).toContain("Plus de <mark");
  expect(html).not.toContain("CSG, TVA");
  expect(html).toContain("Dans quel ordre sont les résultats ?");
  expect(html).not.toContain("fr-pagination");
});

it("montre les cartes entières sans mot-clé", async () => {
  const html = await render({});

  expect(html).toContain("Écrit en mairie");
  expect(html).toContain("CSG, TVA");
  expect(html).not.toContain("result=");
});

it("dit quand un code postal ne désigne pas une seule commune", async () => {
  const html = await render({});

  expect(findSharedPostalCodes).toHaveBeenCalledWith(["25870", "25000"]);
  expect(html.match(/Commune non précisée/g)).toHaveLength(1);
  expect(html).toMatch(/aria-controls="postal-code-25870"[^>]*>Pourquoi \?</);
  expect(html).toMatch(/<dialog[^>]*id="postal-code-25870"/);
  expect(html).toContain(
    "<strong>Geneuille</strong>, <strong>Les Auxons</strong> et <strong>Palise</strong>",
  );
});

it("décrit contribution et compte rendu dans leur encadré et leur pied", async () => {
  const html = await render({});

  expect(html).toContain("Contribution en ligne</span>");
  expect(html).toContain("Compte rendu</span>");
  expect(html).toContain("Déposée le");
  expect(html).toContain("Déposé le");
  expect(html).toContain("Citoyen / Citoyenne");
  expect(html).toContain("Thèmes");
  expect(html.match(/Auteur/g)).toHaveLength(1);
  expect(html).toMatch(/<strong[^>]*>n° 1-2003<\/strong>/);
  expect(html).toMatch(/<strong[^>]*>Réunion du 25 février 2019<\/strong>/);
  expect(html).toContain("Code postal 25870");
  expect(html).toMatch(
    /href="\/search\?place=25440&amp;source=reports"[^>]*>Comptes rendus de réunions locales</,
  );
});

it("mène la source d'une recherche sans lieu à la même recherche dans cette source", async () => {
  const html = await render({ place: "", keyword: "retraite" });

  expect(html).toMatch(
    /href="\/search\?place=&amp;q=retraite&amp;source=contributions"[^>]*>Contributions en ligne</,
  );
});

it("pagine sur toutes les sources, et rattrape un écran au-delà du dernier", async () => {
  const counts = { notebooks: 15, contributions: 10, reports: 0 };

  const second = await render({ pageIndex: 2, perPage: 10 }, counts);

  expect(findReaderPages).toHaveBeenCalledWith(expect.anything(), 10, 5);
  expect(listContributions).toHaveBeenCalledWith(palise, "", {
    source: "contributions",
    offset: 0,
    limit: 5,
  });
  expect(second).toContain("fr-pagination");
  expect(second).toContain('href="/search?place=25440&amp;page=3"');

  const beyond = await render({ pageIndex: 9 }, counts);

  expect(beyond).toContain("Cette page de résultats n’existe pas.");
  expect(beyond).toMatch(
    /href="\/search\?place=25440"[^>]*>Revenir à la première page/,
  );
  expect(beyond).not.toContain("fr-pagination");
});

it("ne cherche pas les codes partagés hors d'une commune", async () => {
  vi.mocked(listContributions).mockResolvedValue([
    { ...hit, authorType: null, postalCode: null, reference: null },
  ]);

  const html = await renderToHtml(
    <ResultList
      place={{ kind: "departments", codes: ["25"] }}
      search={{ ...SEARCH, place: "25" }}
      keyword=""
      counts={{ notebooks: 0, contributions: 1, reports: 0 }}
    />,
  );

  expect(findSharedPostalCodes).not.toHaveBeenCalled();
  expect(html).toContain(">1 résultat</h2>");
  expect(html).not.toContain("Commune non précisée");
  expect(html).not.toContain("Auteur");
  expect(html).not.toContain("Référence");
  expect(html).toMatch(/<strong[^>]*>Contribution<\/strong>/);
});
