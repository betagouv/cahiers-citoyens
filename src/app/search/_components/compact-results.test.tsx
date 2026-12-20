import { expect, it } from "vitest";
import type { DebateHit } from "@/lib/debate-search/list-contributions";
import type { ListedPage } from "@/lib/page-search/reader-pages";
import type { PageSearch } from "@/lib/page-search/search-params";
import type { SearchResult } from "@/lib/page-search/search-results";
import { renderToHtml } from "@/test/render";
import { CompactResults } from "./compact-results";

const SEARCH: PageSearch = {
  place: "25440",
  keyword: "retraite",
  exact: false,
  source: "all",
  pageIndex: 2,
  perPage: 10,
};

const page: ListedPage = {
  notebookId: "CC_A",
  number: 3,
  width: 1200,
  height: 1700,
  text: "Je m’appelle [Nom 1], je pars à la retraite. Les retraites baissent.",
  onlineVersion: 2,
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
  answers: [{ question: "Q ?", text: "Impôt sauf retraite.", choices: [] }],
};

const WORDS = new Set(["retraite", "retraites"]);

function render(
  results: SearchResult[],
  municipality?: string,
  shared = new Set<string>(),
) {
  return renderToHtml(
    <CompactResults
      results={results}
      firstRank={11}
      search={SEARCH}
      keyword="retraite"
      words={WORDS}
      municipality={municipality}
      shared={shared}
    />,
  );
}

it("décrit une page en une ligne qui mène à la page lue seule", async () => {
  const html = await render([{ kind: "page", page }]);

  expect(html).toContain(">Cahier citoyen</span>");
  expect(html).toContain(
    '<a class="bg-none font-bold text-[var(--text-action-high-blue-france)] hover:underline" href="/search?place=25440&amp;q=retraite&amp;result=11">Page 3 · Palise (25870)</a>',
  );
  expect(html).toContain("pars à la <mark");
  expect(html).toContain("[Nom 1]</span>, je pars");
  expect(html).toContain(
    '<strong class="text-[var(--text-default-grey)]">Page 3</strong>',
  );
  expect(html).toContain("2 occurrences");
  expect(html).toContain("Certains passages sont masqués.");
  expect(html).toContain(
    '<a href="/search?place=25440&amp;q=retraite&amp;result=11">Signalez-la</a>',
  );
  expect(html).toContain('src="/notebooks/CC_A/pages/3?v=2"');
});

it("tait les passages masqués et la vignette quand la page n'en a pas", async () => {
  const html = await render([
    {
      kind: "page",
      page: { ...page, text: "Une retraite.", onlineVersion: null },
    },
  ]);

  expect(html).toContain("1 occurrence");
  expect(html).not.toContain("masqués");
  expect(html).not.toContain("<img");
});

it("titre une contribution par son numéro et sa commune, ou son code partagé", async () => {
  const named = await render([{ kind: "contribution", hit }], "Palise (25870)");
  const shared = await render(
    [
      { kind: "contribution", hit },
      {
        kind: "contribution",
        hit: { ...hit, id: "c2", postalCode: null, reference: null },
      },
    ],
    "Palise (25870)",
    new Set(["25870"]),
  );

  expect(named).toContain(">Contribution en ligne</span>");
  expect(named).toContain(">n° 3-2098 · Palise (25870)</a>");
  expect(named).toContain("Impôt sauf <mark");
  expect(named).toContain(
    'href="/search?place=25440&amp;q=retraite&amp;source=contributions">Contributions en ligne<',
  );
  expect(shared).toContain(
    'n° 3-2098 · <span class="font-normal">Commune non précisée</span> (25870)</a>',
  );
  expect(shared).toContain('result=12">Contribution</a>');
});
