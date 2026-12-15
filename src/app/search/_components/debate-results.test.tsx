import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DebateHit } from "@/lib/debate-search/list-contributions";
import {
  countContributions,
  listContributions,
} from "@/lib/debate-search/list-contributions";
import { renderToHtml } from "@/test/render";
import { DebatePreview, DebateResults } from "./debate-results";

vi.mock("@/lib/page-search/matching-words", () => ({
  matchingWords: (keyword: string) =>
    Promise.resolve(new Set(keyword === "" ? [] : keyword.split(" "))),
}));
vi.mock("@/lib/debate-search/list-contributions", () => ({
  DEBATE_PAGE_SIZE: 10,
  countContributions: vi.fn(),
  listContributions: vi.fn(),
}));

const doubs = {
  codes: { kind: "departments", codes: ["25"] },
  label: "Doubs (25)",
  displayName: "Doubs (25)",
  pageCount: 10,
} as const;

const hit: DebateHit = {
  id: "c1",
  reference: "4-00001",
  formKind: "online_contribution",
  themes: ["state_and_public_services"],
  authorType: "citizen",
  postalCode: "25300",
  departmentCode: "25",
  departmentName: "Doubs",
  createdAt: new Date("2019-02-14T10:00:00Z"),
  answers: [
    {
      question: "Que faudrait-il faire ?",
      text: "Plus de médecins.\nVite.",
      choices: [],
    },
    { question: "Faut-il supprimer ?", text: null, choices: ["Non"] },
  ],
};

beforeEach(() => {
  vi.mocked(countContributions).mockReset();
  vi.mocked(listContributions).mockReset();
});

describe("DebateResults", () => {
  it("montre la carte de chaque contribution et la pagination", async () => {
    vi.mocked(countContributions).mockResolvedValue(25);
    vi.mocked(listContributions).mockResolvedValue([hit]);

    const html = await renderToHtml(
      <DebateResults
        place={doubs}
        keyword="médecins"
        typed={{ keyword: "médecins", exact: false }}
        filters={{}}
        pageIndex={2}
      />,
    );

    expect(listContributions).toHaveBeenCalledWith(
      doubs.codes,
      "médecins",
      2,
      {},
    );
    expect(html).toContain(
      "25 contributions du Grand Débat à Doubs (25) contiennent « médecins »",
    );
    expect(html).toContain("Page 2 sur 3");
    expect(html).toContain(">Grand Débat</p>");
    expect(html).toContain('aria-labelledby="debate-c1"');
    expect(html).toMatch(/<h3[^>]*>Que faudrait-il faire \?<\/h3>/);
    expect(html).toContain("fr-badge--blue-ecume");
    expect(html).toMatch(/Plus de <mark[^>]*>médecins<\/mark>\.\nVite\./);
    expect(html).toContain("Faut-il supprimer ? <strong>Non</strong>");
    expect(html).toContain("14 février 2019");
    expect(html).toContain("L’organisation de l’État et des services publics");
    expect(html).toContain("Citoyen / Citoyenne");
    expect(html).toContain(
      'href="/search?place=25&amp;source=debate">Doubs (25)</a>',
    );
    expect(html).toContain("Code postal 25300");
    expect(html).toContain("<strong>Contribution 4-00001</strong>");
    expect(html).toContain(
      'href="/search?place=25&amp;q=m%C3%A9decins&amp;source=debate&amp;page=3"',
    );
  });

  it("garde thème et format dans le compte, la liste, le titre et les liens", async () => {
    vi.mocked(countContributions).mockResolvedValue(25);
    vi.mocked(listContributions).mockResolvedValue([hit]);
    const filters = {
      theme: "state_and_public_services",
      format: "online_contribution",
    } as const;

    const html = await renderToHtml(
      <DebateResults
        place={doubs}
        keyword="médecins"
        typed={{ keyword: "médecins", exact: false }}
        filters={filters}
        pageIndex={1}
      />,
    );

    expect(countContributions).toHaveBeenCalledWith(
      doubs.codes,
      "médecins",
      filters,
    );
    expect(listContributions).toHaveBeenCalledWith(
      doubs.codes,
      "médecins",
      1,
      filters,
    );
    expect(html).toContain(
      "contiennent « médecins », thème «\u00a0L’organisation de l’État et des services publics\u00a0», format «\u00a0Contribution libre\u00a0»</h1>",
    );
    expect(html).toContain(
      'href="/search?place=25&amp;q=m%C3%A9decins&amp;source=debate&amp;theme=etat-et-services-publics&amp;format=contribution-libre&amp;page=2"',
    );
  });

  it("laisse de côté les informations absentes", async () => {
    vi.mocked(countContributions).mockResolvedValue(1);
    vi.mocked(listContributions).mockResolvedValue([
      {
        ...hit,
        reference: null,
        formKind: "local_meeting_report",
        themes: ["ecological_transition", "taxes_and_public_spending"],
        authorType: null,
        postalCode: null,
        departmentCode: null,
        departmentName: null,
      },
    ]);

    const html = await renderToHtml(
      <DebateResults
        place={undefined}
        keyword=""
        typed={{ keyword: "", exact: false }}
        filters={{}}
        pageIndex={1}
      />,
    );

    expect(html).toContain("1 contribution du Grand Débat");
    expect(html).toContain(">Thèmes</dt>");
    expect(html).not.toContain("Auteur");
    expect(html).not.toContain("Code postal");
    expect(html).not.toContain("Référence");
    expect(html).not.toContain("Page 1 sur");
    expect(html).toContain("<strong>Compte rendu de réunion</strong>");
  });

  it("affiche l'avis reçu sous le titre", async () => {
    vi.mocked(countContributions).mockResolvedValue(1);
    vi.mocked(listContributions).mockResolvedValue([hit]);

    const html = await renderToHtml(
      <DebateResults
        place={doubs}
        keyword="revoir"
        typed={{ keyword: "revoir", exact: false }}
        filters={{}}
        pageIndex={1}
        notice={<p>Aucune page des cahiers.</p>}
        emptyHelp={<p>Pistes</p>}
      />,
    );

    expect(html).toMatch(/<\/h1><p>Aucune page des cahiers\.<\/p>/);
    expect(html).not.toContain("Pistes");
  });

  it("conseille d'affiner au-delà de 10 000 contributions", async () => {
    vi.mocked(countContributions).mockResolvedValue(10_001);
    vi.mocked(listContributions).mockResolvedValue([hit]);

    const html = await renderToHtml(
      <DebateResults
        place={undefined}
        keyword="impôt"
        typed={{ keyword: "impôt", exact: false }}
        filters={{}}
        pageIndex={1}
      />,
    );

    expect(html).toMatch(/Plus de 10.000 résultats\. Affinez avec un lieu ou/);
  });

  it("nomme le département par son code quand son nom manque", async () => {
    vi.mocked(countContributions).mockResolvedValue(1);
    vi.mocked(listContributions).mockResolvedValue([
      { ...hit, departmentName: null },
    ]);

    const html = await renderToHtml(
      <DebateResults
        place={doubs}
        keyword=""
        typed={{ keyword: "", exact: false }}
        filters={{}}
        pageIndex={1}
      />,
    );

    expect(html).toContain(">Département (25)</a>");
  });

  it("propose de revenir à la première page au-delà de la dernière", async () => {
    vi.mocked(countContributions).mockResolvedValue(3);
    vi.mocked(listContributions).mockResolvedValue([]);

    const html = await renderToHtml(
      <DebateResults
        place={doubs}
        keyword="eau"
        typed={{ keyword: "eau", exact: false }}
        filters={{}}
        pageIndex={9}
      />,
    );

    expect(html).toContain("Cette page de résultats n’existe pas.");
    expect(html).toContain(
      'href="/search?place=25&amp;q=eau&amp;source=debate"',
    );
    expect(html).not.toContain("<article");
  });

  it("dit qu'aucune contribution ne correspond", async () => {
    vi.mocked(countContributions).mockResolvedValue(0);
    vi.mocked(listContributions).mockResolvedValue([]);

    const html = await renderToHtml(
      <DebateResults
        place={doubs}
        keyword="xyz"
        typed={{ keyword: "xyz", exact: false }}
        filters={{}}
        pageIndex={1}
        emptyHelp={<p>Pistes</p>}
      />,
    );

    expect(html).toContain(
      "Aucune contribution du Grand Débat à Doubs (25) ne contient « xyz »",
    );
    expect(html).not.toContain("n’existe pas");
    expect(html).toContain("<p>Pistes</p>");
  });
});

describe("DebatePreview", () => {
  it("montre les premières contributions et un lien vers toutes", async () => {
    vi.mocked(countContributions).mockResolvedValue(1200);
    vi.mocked(listContributions).mockResolvedValue([hit]);

    const html = await renderToHtml(
      <DebatePreview
        place={undefined}
        keyword="médecins"
        typed={{ keyword: "médecins", exact: false }}
      />,
    );

    expect(listContributions).toHaveBeenCalledWith(undefined, "médecins", 1, {
      pageSize: 3,
    });
    expect(html).toContain('<h2 id="debate-title"');
    expect(html).toContain(
      'href="/search?place=&amp;q=m%C3%A9decins&amp;source=debate"',
    );
    expect(html).toMatch(/Voir les 1.200 contributions du Grand Débat/);
  });

  it("se passe du lien quand tout est déjà montré", async () => {
    vi.mocked(countContributions).mockResolvedValue(0);
    vi.mocked(listContributions).mockResolvedValue([]);

    const html = await renderToHtml(
      <DebatePreview
        place={doubs}
        keyword="xyz"
        typed={{ keyword: "xyz", exact: false }}
      />,
    );

    expect(html).toContain("Aucune contribution du Grand Débat");
    expect(html).not.toContain("<ol");
    expect(html).not.toContain("Voir les");
  });
});
