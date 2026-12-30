import { describe, expect, it } from "vitest";
import type { OnlineDepartment } from "./departments";
import { onlineSummary, publicationSummary } from "./online-summary";

function online(code: string): OnlineDepartment {
  return {
    code,
    name: `Département ${code}`,
    notebookCount: 1,
  };
}

describe("onlineSummary", () => {
  it("annonce qu'aucun cahier n'est encore consultable", () => {
    expect(onlineSummary([])).toBe(
      "Aucun cahier n’est encore consultable. Les cahiers sont mis en ligne progressivement, département par département.",
    );
  });

  it("dit un seul département au singulier", () => {
    expect(onlineSummary([online("04")])).toBe(
      "Les cahiers sont consultables aujourd’hui dans 1 département.",
    );
  });

  it("regroupe les départements d'outre-mer", () => {
    expect(
      onlineSummary([online("04"), online("25"), online("971"), online("974")]),
    ).toBe(
      "Les cahiers sont consultables aujourd’hui dans 2 départements et les outre-mer.",
    );
  });

  it("nomme les seuls outre-mer", () => {
    expect(onlineSummary([online("971")])).toBe(
      "Les cahiers sont consultables aujourd’hui dans les outre-mer.",
    );
  });
});

describe("publicationSummary", () => {
  it("compte les cahiers et nomme les lieux", () => {
    expect(
      publicationSummary([
        { code: "04", name: "A", notebookCount: 30 },
        { code: "25", name: "B", notebookCount: 1000 },
        { code: "971", name: "C", notebookCount: 0 },
      ]).replaceAll("\u202f", " "),
    ).toBe("1 030 cahiers en ligne dans 2 départements et les outre-mer");
  });

  it("dit un seul cahier au singulier", () => {
    expect(publicationSummary([online("04")])).toBe(
      "1 cahier en ligne dans 1 département",
    );
  });

  it("dit qu'aucun cahier n'est en ligne", () => {
    expect(publicationSummary([])).toBe("Aucun cahier n’est encore en ligne.");
  });
});
