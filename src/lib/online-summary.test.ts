import { describe, expect, it } from "vitest";
import type { OnlineDepartment } from "./departments";
import { onlineSummary } from "./online-summary";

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
