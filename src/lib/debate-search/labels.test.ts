import { describe, expect, it } from "vitest";
import { formatNumber } from "@/lib/format";
import { contributionLabel, debateSummary, formatDebateDate } from "./labels";
import type { DebateHit } from "./list-contributions";

const hit: DebateHit = {
  id: "c1",
  reference: "4-00001",
  formKind: "online_contribution",
  themes: [],
  authorType: null,
  postalCode: null,
  departmentCode: null,
  departmentName: null,
  createdAt: new Date("2019-02-14T23:30:00Z"),
  answers: [],
};

describe("formatDebateDate", () => {
  it("écrit la date à l'heure de Paris", () => {
    expect(formatDebateDate(hit.createdAt)).toBe("15 février 2019");
  });
});

describe("contributionLabel", () => {
  it("nomme la contribution par sa référence", () => {
    expect(contributionLabel(hit)).toBe("Contribution 4-00001");
    expect(contributionLabel({ ...hit, reference: null })).toBe("Contribution");
    expect(
      contributionLabel({ ...hit, formKind: "local_meeting_report" }),
    ).toBe("Compte rendu de réunion");
  });
});

describe("debateSummary", () => {
  it("dit combien de contributions contiennent le mot", () => {
    expect(debateSummary(4, "médecin", "Pontarlier (25)")).toBe(
      "4 contributions du Grand Débat à Pontarlier (25) contiennent « médecin »",
    );
    expect(debateSummary(1, "médecin", undefined)).toBe(
      "1 contribution du Grand Débat contient « médecin »",
    );
    expect(debateSummary(1200, "", "Doubs (25)")).toBe(
      `${formatNumber(1200)} contributions du Grand Débat à Doubs (25)`,
    );
  });

  it("dit quand aucune contribution ne correspond", () => {
    expect(debateSummary(0, "", "Doubs (25)")).toBe(
      "Aucune contribution du Grand Débat à Doubs (25)",
    );
    expect(debateSummary(0, "xyz", undefined)).toBe(
      "Aucune contribution du Grand Débat ne contient « xyz »",
    );
  });

  it("finit par le thème et le format choisis", () => {
    const filters = {
      theme: "ecological_transition",
      format: "local_meeting_report",
    } as const;
    const suffix =
      ", thème «\u00a0La transition écologique\u00a0», format «\u00a0Compte rendu de réunion locale\u00a0»";

    expect(debateSummary(4, "eau", "Doubs (25)", filters)).toBe(
      `4 contributions du Grand Débat à Doubs (25) contiennent « eau »${suffix}`,
    );
    expect(debateSummary(1, "", undefined, filters)).toBe(
      `1 contribution du Grand Débat${suffix}`,
    );
    expect(debateSummary(0, "eau", undefined, filters)).toBe(
      `Aucune contribution du Grand Débat ne contient « eau »${suffix}`,
    );
    expect(debateSummary(0, "", undefined, filters)).toBe(
      `Aucune contribution du Grand Débat${suffix}`,
    );
  });
});
