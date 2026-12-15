import { beforeEach, describe, expect, it } from "vitest";
import type { MatomoCommand } from "@/lib/matomo";
import { createPageTracker } from "./page-tracker";
import type { SearchReport } from "./search-report";

const SITE = "https://site.example";
const RESULTS = { url: `${SITE}/search?place=42&q=eau`, title: "« eau »" };
const WATER: SearchReport = {
  kind: "keyword",
  key: "/search?place=42&q=eau",
  keyword: "eau",
  source: "all",
  resultCount: 7,
  filters: [{ action: "Lieu", name: "Département" }],
};

let sent: MatomoCommand[];

function start(referrer = "") {
  return createPageTracker((command) => sent.push(command), {
    origin: SITE,
    referrer: () => referrer,
  });
}

// Les seules commandes qui envoient une requête.
function tracked() {
  return sent.filter(([name]) => String(name).startsWith("track"));
}

beforeEach(() => {
  sent = [];
});

describe("createPageTracker", () => {
  it("compte la page d'arrivée, sa provenance réduite à l'origine", () => {
    const tracker = start("https://moteur.example/?q=gaston");

    tracker.enterPage({ url: `${SITE}/faq#x`, title: "Questions fréquentes" });

    expect(sent).toEqual([
      ["setReferrerUrl", "https://moteur.example/"],
      ["setCustomUrl", `${SITE}/faq`],
      ["setDocumentTitle", "Questions fréquentes"],
      ["trackPageView"],
      ["enableLinkTracking"],
    ]);
  });

  it("ne recompte pas la même page, ancre comprise", () => {
    const tracker = start();
    tracker.enterPage({ url: `${SITE}/faq`, title: "FAQ" });
    tracker.enterPage({ url: `${SITE}/faq#footer`, title: "FAQ" });

    expect(tracked()).toEqual([["trackPageView"]]);
  });

  it("donne la page quittée, qu'elle compte si rien ne l'était encore", () => {
    const tracker = start();
    const faq = { url: `${SITE}/faq#x`, title: "FAQ" };

    expect(tracker.leftUrl(() => faq)).toBe(`${SITE}/faq#x`);
    expect(tracker.leftUrl(() => RESULTS)).toBe(`${SITE}/faq#x`);
    expect(tracked()).toEqual([["trackPageView"]]);
  });

  it("remplace un titre resté de la recherche précédente", () => {
    start().enterPage({ url: `${SITE}/faq`, title: "« gaston » à Loire (42)" });

    expect(sent).toContainEqual(["setDocumentTitle", "Cahiers citoyens"]);
  });

  it("suit une recherche par mot-clé une fois, à la place de la page vue", () => {
    const tracker = start();
    tracker.enterPage(RESULTS);
    expect(tracked()).toEqual([]);

    tracker.reportSearch(RESULTS, WATER);
    tracker.reportSearch(RESULTS, WATER);

    expect(tracked()).toEqual([
      ["trackSiteSearch", "eau", "Toutes les sources", 7],
      ["trackEvent", "Filtre de recherche", "Lieu", "Département"],
    ]);
  });

  it("compte la page suivante, puis le retour, comme des pages vues", () => {
    const tracker = start();
    tracker.reportSearch(RESULTS, WATER);
    sent = [];

    tracker.reportSearch({ ...RESULTS, url: `${RESULTS.url}&page=2` }, WATER);
    tracker.reportSearch(RESULTS, WATER);

    expect(tracked()).toEqual([["trackPageView"], ["trackPageView"]]);
    expect(sent).toContainEqual([
      "setReferrerUrl",
      `${SITE}/search?place=42&page=2`,
    ]);
  });

  it("compte une recherche quittée avant son résultat comme une page vue", () => {
    const tracker = start();
    tracker.enterPage(RESULTS);
    tracker.enterPage({ url: `${SITE}/faq`, title: "FAQ" });

    expect(sent.map(([name, value]) => [name, value])).toEqual([
      ["setReferrerUrl", ""],
      ["setCustomUrl", `${SITE}/search?place=42`],
      ["setDocumentTitle", "Recherche par mot-clé"],
      ["enableLinkTracking", undefined],
      ["trackPageView", undefined],
      ["setReferrerUrl", `${SITE}/search?place=42`],
      ["setCustomUrl", `${SITE}/faq`],
      ["setDocumentTitle", "FAQ"],
      ["trackPageView", undefined],
      ["enableLinkTracking", undefined],
    ]);
  });

  it("ajoute à la page vue d'une question son seul événement", () => {
    const page = { url: `${SITE}/search?q=gaston`, title: "Rechercher" };

    start().reportSearch(page, {
      kind: "question",
      key: "gaston",
      hasResults: true,
      filters: [],
    });

    expect(tracked()).toEqual([
      ["trackPageView"],
      ["trackEvent", "Recherche", "Question", "Avec résultat"],
    ]);
    expect(JSON.stringify(sent)).not.toContain("gaston");
  });
});
