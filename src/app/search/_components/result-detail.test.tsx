import { beforeEach, expect, it, vi } from "vitest";
import {
  type DebateHit,
  listContributions,
} from "@/lib/debate-search/list-contributions";
import { findSharedPostalCodes } from "@/lib/debate-search/shared-postal-codes";
import { countResults } from "@/lib/page-search/count-results";
import type { ResolvedPlace } from "@/lib/page-search/find-place";
import { matchingWords } from "@/lib/page-search/matching-words";
import {
  type ListedPage,
  findReaderPages,
} from "@/lib/page-search/reader-pages";
import type { PageSearch } from "@/lib/page-search/search-params";
import { renderToHtml } from "@/test/render";
import { ResultDetail } from "./result-detail";

vi.mock("@/lib/page-search/count-results", () => ({ countResults: vi.fn() }));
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

const palise: ResolvedPlace = {
  codes: { kind: "municipality", code: "25440" },
  label: "Palise (25)",
  displayName: "Palise (25870)",
  pageCount: 2,
};

const SEARCH: PageSearch = {
  place: "25440",
  keyword: "retraite",
  exact: false,
  source: "all",
  pageIndex: 1,
  perPage: 10,
};

const page: ListedPage = {
  notebookId: "CC_A",
  number: 3,
  width: 1200,
  height: 1700,
  text: "Les retraites.\n\nLa retraite et la retraite.",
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
  reference: "3-2098",
  formKind: "online_contribution",
  themes: [],
  authorType: null,
  postalCode: "25870",
  departmentCode: "25",
  departmentName: "Doubs",
  createdAt: new Date("2019-01-13T10:00:00Z"),
  meetingDate: null,
  answers: [{ question: "Q ?", text: "Une retraite.", choices: [] }],
};

function render(rank: number, search: Partial<PageSearch> = {}) {
  return renderToHtml(
    <ResultDetail
      place={palise}
      search={{ ...SEARCH, ...search, result: rank }}
      keyword="retraite"
      rank={rank}
    />,
  );
}

beforeEach(() => {
  vi.mocked(countResults).mockReset().mockResolvedValue({
    pageCount: 2,
    contributionCount: 38,
    reportCount: 0,
  });
  vi.mocked(findReaderPages).mockReset().mockResolvedValue([page]);
  vi.mocked(listContributions).mockReset().mockResolvedValue([hit]);
  vi.mocked(findSharedPostalCodes).mockReset().mockResolvedValue([]);
  vi.mocked(matchingWords)
    .mockReset()
    .mockResolvedValue(new Set(["retraite", "retraites"]));
});

it("montre la première page trouvée, sans résultat précédent", async () => {
  const html = await render(1);

  expect(findReaderPages).toHaveBeenCalledWith(
    { place: palise.codes, keyword: "retraite" },
    0,
    1,
  );
  expect(html).toMatch(
    /href="\/search\?place=25440&amp;q=retraite"[^>]*>Retour aux résultats</,
  );
  expect(html).toContain(
    '<h1 id="results-title" class="fr-h3 fr-mb-0">Palise (25870) · Cahier citoyen 1 · Page 3</h1>',
  );
  expect(html).toContain(
    "3 occurrences de « <strong>retraite</strong> » sur cette page",
  );
  expect(html).toContain("Exporter");
  expect(html).toContain("Écrit en mairie");
  expect(html).toMatch(/<button[^>]*disabled="">Résultat précédent<\/button>/);
  expect(html).toContain("Résultat <strong>1</strong> sur 40");
  expect(html).toMatch(
    /rel="next" href="\/search\?place=25440&amp;q=retraite&amp;result=2">Résultat suivant</,
  );
});

it("montre la dernière contribution, et revient à son écran", async () => {
  vi.mocked(findSharedPostalCodes).mockResolvedValue([
    { postalCode: "25870", municipalities: ["Geneuille", "Palise"] },
  ]);

  const html = await render(38, { perPage: 20, source: "contributions" });

  expect(findReaderPages).not.toHaveBeenCalled();
  expect(listContributions).toHaveBeenCalledWith(palise.codes, "retraite", {
    source: "contributions",
    offset: 37,
    limit: 1,
  });
  expect(html).toMatch(
    /href="\/search\?place=25440&amp;q=retraite&amp;source=contributions&amp;per_page=20&amp;page=2"[^>]*>Retour aux résultats</,
  );
  expect(html).toContain(
    ">Commune non précisée (25870) · Contribution en ligne · n° 3-2098</h1>",
  );
  expect(html).not.toContain("Exporter");
  expect(html).toContain(
    "1 occurrence de « <strong>retraite</strong> » dans cette contribution",
  );
  expect(html).toMatch(/<dialog[^>]*id="postal-code-25870"/);
  expect(html).toMatch(/rel="prev" href="[^"]*result=37">Résultat précédent</);
  expect(html).toMatch(/<button[^>]*disabled="">Résultat suivant<\/button>/);
});

it("dit qu'un rang au-delà de la liste n'existe pas", async () => {
  const html = await render(41);

  expect(html).toContain("Ce résultat n’existe pas");
  expect(html).toMatch(
    /href="\/search\?place=25440&amp;q=retraite"[^>]*>Revenir aux résultats</,
  );
});

it("situe un compte rendu sans mot-clé ni lieu", async () => {
  vi.mocked(countResults).mockResolvedValue({
    pageCount: 0,
    contributionCount: 0,
    reportCount: 1,
  });
  vi.mocked(listContributions).mockResolvedValue([
    { ...hit, formKind: "local_meeting_report", meetingDate: "2019-02-25" },
  ]);

  const html = await renderToHtml(
    <ResultDetail
      place={undefined}
      search={{ ...SEARCH, place: "", keyword: "", result: 1 }}
      keyword=""
      rank={1}
    />,
  );

  expect(html).toContain(
    ">Code postal 25870 · Compte rendu · Réunion du 25 février 2019</h1>",
  );
  expect(html).not.toContain("occurrence");
  expect(findSharedPostalCodes).not.toHaveBeenCalled();
});
