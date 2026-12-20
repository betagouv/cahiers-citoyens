import { describe, expect, it } from "vitest";
import {
  parseKeywordLines,
  parsePageCount,
  parsePlaceSuggestions,
  parseWordSuggestions,
} from "./responses";

const charolles = {
  kind: "municipality",
  code: "71106",
  name: "Charolles",
  departmentCode: "71",
  departmentName: "Saône-et-Loire",
  pageCount: 286,
  contributionCount: 0,
  reportCount: 0,
};

describe("parsePlaceSuggestions", () => {
  it("garde les propositions bien formées", () => {
    const outreMer = { ...charolles, departmentName: null, kind: "department" };
    const former = {
      ...charolles,
      kind: "formerMunicipality",
      currentName: "Commune Actuelle",
    };

    expect(
      parsePlaceSuggestions({
        suggestions: [
          charolles,
          outreMer,
          former,
          { ...charolles, kind: "region" },
          { ...charolles, kind: "formerMunicipality" },
        ],
      }),
    ).toEqual([charolles, outreMer, former]);
  });

  it("lit une réponse en cache d'avant les contributions ou les comptes rendus comme 0", () => {
    const cached: Partial<typeof charolles> = { ...charolles };
    delete cached.contributionCount;
    delete cached.reportCount;

    expect(parsePlaceSuggestions({ suggestions: [cached] })).toEqual([
      charolles,
    ]);
  });

  it.each([
    null,
    "texte",
    { suggestions: "non" },
    { suggestions: [null, { ...charolles, pageCount: "286" }] },
    { suggestions: [{ ...charolles, departmentName: 3 }] },
    { suggestions: [{ ...charolles, contributionCount: "12" }] },
    { suggestions: [{ ...charolles, reportCount: "1" }] },
  ])("écarte %j", (json) => {
    expect(parsePlaceSuggestions(json)).toEqual([]);
  });
});

describe("parseWordSuggestions", () => {
  it("garde les mots et leurs comptes, 0 contribution ni compte rendu par défaut", () => {
    expect(
      parseWordSuggestions({
        suggestions: [
          {
            word: "retraite",
            pageCount: 7,
            contributionCount: 40,
            reportCount: 1,
          },
          { word: "retraites", pageCount: 4 },
          { word: "retraités" },
          { pageCount: 1 },
          { word: "retraiter", pageCount: 1, reportCount: "2" },
        ],
      }),
    ).toEqual([
      { word: "retraite", pageCount: 7, contributionCount: 40, reportCount: 1 },
      { word: "retraites", pageCount: 4, contributionCount: 0, reportCount: 0 },
    ]);
  });
});

describe("parsePageCount", () => {
  it("lit le nombre de pages, de contributions et de comptes rendus", () => {
    expect(
      parsePageCount({ pageCount: 7, contributionCount: 2, reportCount: 1 }),
    ).toEqual({ pageCount: 7, contributionCount: 2, reportCount: 1 });
    expect(parsePageCount({ pageCount: 7 })).toBeUndefined();
    expect(
      parsePageCount({ pageCount: 7, contributionCount: 2 }),
    ).toBeUndefined();
    expect(
      parsePageCount({ pageCount: "7", contributionCount: 2 }),
    ).toBeUndefined();
    expect(parsePageCount(undefined)).toBeUndefined();
  });
});

describe("parseKeywordLines", () => {
  it("regroupe les contours par page, dans l'ordre reçu", () => {
    expect(
      parseKeywordLines({
        lines: [
          { page: 1, points: "0,0 1,1" },
          { page: 3, points: "2,2 3,3" },
          { page: 1, points: "4,4 5,5" },
          { page: "1", points: "6,6" },
        ],
      }),
    ).toEqual(
      new Map([
        [1, ["0,0 1,1", "4,4 5,5"]],
        [3, ["2,2 3,3"]],
      ]),
    );
  });

  it.each([undefined, "texte", { lines: "non" }])(
    "ne trace rien pour %j",
    (json) => {
      expect(parseKeywordLines(json)).toEqual(new Map());
    },
  );
});
