import { describe, expect, it } from "vitest";
import type { PageSearch } from "@/lib/page-search/search-params";
import { eventCommands, siteSearchCommand, usedFilters } from "./search-report";

const SEARCH: PageSearch = {
  place: "",
  keyword: "",
  exact: false,
  source: "all",
  pageIndex: 1,
  notebookId: "",
  display: "single",
};

describe("usedFilters", () => {
  it("ne relève rien d'une recherche partout, par mot-clé seul", () => {
    expect(usedFilters({ ...SEARCH, keyword: "eau" }, undefined)).toEqual([]);
    expect(usedFilters({ ...SEARCH, exact: true }, undefined)).toEqual([]);
  });

  it("relève chaque filtre actif, sans dire quel lieu", () => {
    const search: PageSearch = {
      ...SEARCH,
      place: "71106",
      keyword: "« eau potable »",
      exact: true,
      source: "debate",
      theme: "ecological_transition",
      format: "local_meeting_report",
    };

    expect(
      usedFilters(search, { kind: "municipality", code: "71106" }),
    ).toEqual([
      { action: "Lieu", name: "Commune" },
      { action: "Source", name: "Grand Débat" },
      { action: "Thème", name: "transition-ecologique" },
      { action: "Format", name: "compte-rendu-de-reunion" },
      { action: "Expression exacte", name: "Oui" },
      { action: "Correction refusée", name: "Oui" },
    ]);
  });

  it("distingue le département de la commune", () => {
    expect(usedFilters(SEARCH, { kind: "departments", codes: ["71"] })).toEqual(
      [{ action: "Lieu", name: "Département" }],
    );
  });
});

describe("commandes Matomo", () => {
  const filters = [{ action: "Lieu", name: "Commune" }];

  it("suit un mot-clé comme recherche interne, zéro résultat compris", () => {
    const report = {
      kind: "keyword",
      key: "/search?place=71106&q=eau",
      keyword: "eau",
      source: "notebooks",
      resultCount: 0,
      filters,
    } as const;

    expect(siteSearchCommand(report)).toEqual([
      "trackSiteSearch",
      "eau",
      "Cahiers citoyens",
      0,
    ]);
    expect(eventCommands(report)).toEqual([
      ["trackEvent", "Filtre de recherche", "Lieu", "Commune"],
    ]);
  });

  it.each([
    ["browse", true, "Sans mot-clé", "Avec résultat"],
    ["question", false, "Question", "Sans résultat"],
    ["unknown-place", false, "Lieu inconnu", "Sans résultat"],
  ] as const)(
    "suit « %s » par un événement",
    (kind, hasResults, action, outcome) => {
      const report = { kind, key: "gaston", hasResults, filters };

      expect(siteSearchCommand(report)).toBeUndefined();
      expect(eventCommands(report)).toEqual([
        ["trackEvent", "Recherche", action, outcome],
        ["trackEvent", "Filtre de recherche", "Lieu", "Commune"],
      ]);
    },
  );
});
