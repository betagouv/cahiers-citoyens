import { describe, expect, it } from "vitest";
import { onlineContributionReader } from "./online-contribution";

const header = [
  "id",
  "reference",
  "title",
  "createdAt",
  "publishedAt",
  "updatedAt",
  "trashed",
  "trashedStatus",
  "authorId",
  "authorType",
  "authorZipCode",
  "QUXVlc3Rpb246MTY5 - Que pensez-vous de l'organisation de l'Etat ?",
  "QUXVlc3Rpb246MjA0 - Estimez-vous avoir accès aux services publics ?",
  "QUXVlc3Rpb246MTcy - Si non, lesquels ? ",
];

const departments = new Set(["25"]);

function row(overrides: Partial<Record<string, string>> = {}): string[] {
  const values: Record<string, string> = {
    id: "contribution-fictive-1",
    reference: "4-00001",
    title: "Titre fictif",
    createdAt: "2019-02-14 10:00:00",
    publishedAt: "2019-02-14 10:00:00",
    updatedAt: "",
    trashed: "false",
    authorId: "auteur-fictif",
    authorType: "Élu / élue et Institution",
    authorZipCode: "25300",
    ...overrides,
  };
  return header.map((name, index) =>
    index < 11 ? (values[name] ?? "") : (values[`q${index}`] ?? ""),
  );
}

describe("onlineContributionReader", () => {
  const reader = onlineContributionReader(
    header,
    "organisation-de-letat-et-des-services-publics",
    departments,
  );

  it("lit les questions de l'en-tête, sans le « Q » de l'export", () => {
    expect(reader.questions).toEqual([
      {
        id: "UXVlc3Rpb246MTY5",
        formId: "organisation-de-letat-et-des-services-publics",
        position: 1,
        title: "Que pensez-vous de l'organisation de l'Etat ?",
      },
      {
        id: "UXVlc3Rpb246MjA0",
        formId: "organisation-de-letat-et-des-services-publics",
        position: 2,
        title: "Estimez-vous avoir accès aux services publics ?",
      },
      {
        id: "UXVlc3Rpb246MTcy",
        formId: "organisation-de-letat-et-des-services-publics",
        position: 3,
        title: "Si non, lesquels ?",
      },
    ]);
  });

  it("lit une contribution, ses réponses ouvertes et fermées", () => {
    expect(
      reader.parse(row({ q11: " Une réponse libre. ", q12: "Non", q13: "  " })),
    ).toEqual({
      id: "contribution-fictive-1",
      formId: "organisation-de-letat-et-des-services-publics",
      reference: "4-00001",
      title: "Titre fictif",
      authorId: "auteur-fictif",
      authorType: "elected_official_or_institution",
      postalCode: "25300",
      departmentCode: "25",
      createdAt: "2019-02-14 10:00:00",
      publishedAt: "2019-02-14 10:00:00",
      updatedAt: null,
      answers: [
        {
          questionId: "UXVlc3Rpb246MTY5",
          text: "Une réponse libre.",
          choices: [],
        },
        { questionId: "UXVlc3Rpb246MjA0", text: null, choices: ["Non"] },
      ],
      meetingReport: null,
    });
  });

  it("n'importe pas une contribution mise à la corbeille", () => {
    expect(reader.parse(row({ trashed: "true" }))).toBeNull();
  });
});
