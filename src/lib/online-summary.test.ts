import { describe, expect, it } from "vitest";
import type { OnlineDepartment } from "./departments";
import {
  onlineSummary,
  publicationLinkLabel,
  publishedMonthTitle,
} from "./online-summary";

function online(code: string): OnlineDepartment {
  return {
    code,
    name: `Département ${code}`,
    notebookCount: 1,
    lastPublishedMonth: "2027-04",
  };
}

describe("onlineSummary", () => {
  it("annonce qu'aucun cahier n'est encore consultable", () => {
    expect(onlineSummary([], 101)).toBe(
      "Aucun cahier n'est encore consultable. Les cahiers sont mis en ligne progressivement, département par département.",
    );
  });

  it("dit un seul département au singulier", () => {
    expect(onlineSummary([online("04")], 101)).toBe(
      "1 département sur 101 a ses cahiers en ligne.",
    );
  });

  it("compte chaque département en ligne, outre-mer compris", () => {
    expect(
      onlineSummary([online("04"), online("25"), online("971")], 101),
    ).toBe("3 départements sur 101 ont leurs cahiers en ligne.");
  });
});

describe("publishedMonthTitle", () => {
  it("écrit le mois en toutes lettres", () => {
    expect(publishedMonthTitle("2027-04")).toBe("Mis en ligne en avril 2027");
    expect(publishedMonthTitle("2027-12")).toBe(
      "Mis en ligne en décembre 2027",
    );
  });
});

describe("publicationLinkLabel", () => {
  it("compte les départements en ligne", () => {
    expect(publicationLinkLabel(34)).toBe(
      "Voir les 34 départements en ligne et ceux à venir",
    );
    expect(publicationLinkLabel(1)).toBe(
      "Voir le département en ligne et ceux à venir",
    );
    expect(publicationLinkLabel(0)).toBe("Voir les départements à venir");
  });

  it("ne compte rien quand la liste est illisible", () => {
    expect(publicationLinkLabel()).toBe(
      "Voir l'état de publication de tous les départements",
    );
  });
});
