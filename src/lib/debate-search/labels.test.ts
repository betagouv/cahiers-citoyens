import { describe, expect, it } from "vitest";
import { contributionLabel, formatDebateDate } from "./labels";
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
  meetingDate: null,
  answers: [],
};

describe("formatDebateDate", () => {
  it("écrit la date à l'heure de Paris", () => {
    expect(formatDebateDate(hit.createdAt)).toBe("15 février 2019");
  });
});

describe("contributionLabel", () => {
  it("nomme la contribution par sa référence", () => {
    expect(contributionLabel(hit)).toBe("n° 4-00001");
    expect(contributionLabel({ ...hit, reference: null })).toBe("Contribution");
  });

  it("nomme le compte rendu par le jour de sa réunion", () => {
    const report = { ...hit, formKind: "local_meeting_report" } as const;

    expect(contributionLabel({ ...report, meetingDate: "2019-02-25" })).toBe(
      "Réunion du 25 février 2019",
    );
    expect(contributionLabel(report)).toBe("Réunion locale");
  });
});
