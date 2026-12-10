import { describe, expect, it } from "vitest";
import {
  MEETING_REPORT_QUESTIONS,
  meetingReportReader,
} from "./meeting-report";

const header = [
  "Création",
  "Dernière modification",
  "Anonyme",
  "Brouillon",
  "Titre",
  "Etiez vous",
  "Combien de participants etaient presents",
  "La reunion est elle referencee sur la plateforme",
  "Renseignez le lien de votre reunion sur la plateforme",
  "Indiquez le lieu et la date de votre reunion",
  "Sur quel s theme s votre reunion a t elle porte",
  "Comment la reunion sest elle passee",
  "Quels ont ete les constats ou les diagnostics exprimes sur les themes du debat",
  "Quelles sont les propositions qui ont emerge des discussions",
  "Des avis divers voire opposes se sont ils exprimes",
  "Supports",
  "Photographies",
  "Video",
  "Documents",
  "Code postal",
  "Code département",
  "Département",
  "Région",
  "Ville",
  "Motif de modération",
];

const departments = new Set(["01", "25"]);

function row(values: Partial<Record<string, string>> = {}): string[] {
  const base: Record<string, string> = {
    Création: "2019-02-13 17:28:24",
    "Dernière modification": "2019-02-14 09:00:00",
    Brouillon: "Non",
    Titre: "Réunion fictive",
    "Etiez vous": "organisateur de la réunion",
    "Combien de participants etaient presents": "20",
    "Indiquez le lieu et la date de votre reunion": "07/03/2019",
    "Sur quel s theme s votre reunion a t elle porte":
      "Transition écologique;Fiscalité et dépenses publiques",
    "Quelles sont les propositions qui ont emerge des discussions":
      " Ouvrir une maison de santé. ",
    "Code postal": "25300",
    "Code département": "25",
    Ville: "Commune-Fictive",
    ...values,
  };
  return header.map((name) => base[name] ?? "");
}

const reader = meetingReportReader(header, departments);

describe("meetingReportReader", () => {
  it("numérote les quatre questions ouvertes du formulaire", () => {
    expect(
      MEETING_REPORT_QUESTIONS.map(({ id, position }) => [id, position]),
    ).toEqual([
      ["cr-ril/how-it-went", 1],
      ["cr-ril/findings", 2],
      ["cr-ril/proposals", 3],
      ["cr-ril/disagreements", 4],
    ]);
  });

  it("lit un compte rendu publié", () => {
    const parsed = reader.parse(row());
    expect(parsed?.id).toMatch(/^cr-ril-[0-9a-f]{32}$/);
    expect({ ...parsed, id: "cr-ril-fictif" }).toEqual({
      id: "cr-ril-fictif",
      formId: "cr-ril",
      reference: null,
      title: "Réunion fictive",
      authorId: null,
      authorType: null,
      postalCode: "25300",
      departmentCode: "25",
      createdAt: "2019-02-13 17:28:24",
      publishedAt: null,
      updatedAt: "2019-02-14 09:00:00",
      answers: [
        {
          questionId: "cr-ril/proposals",
          text: "Ouvrir une maison de santé.",
          choices: [],
        },
      ],
      meetingReport: {
        authorRole: "organizer",
        participantCount: 20,
        meetingDate: "2019-03-07",
        themes: ["ecological_transition", "taxes_and_public_spending"],
        municipalityName: "Commune-Fictive",
        eventUrl: null,
        photos: null,
        video: null,
        documents: null,
      },
    });
  });

  it("donne le même identifiant à la même ligne, un autre à une autre", () => {
    expect(reader.parse(row())?.id).toBe(reader.parse(row())?.id);
    expect(reader.parse(row({ Titre: "Autre" }))?.id).not.toBe(
      reader.parse(row())?.id,
    );
  });

  it("laisse vides les champs non renseignés ou impossibles", () => {
    const parsed = reader.parse(
      row({
        "Etiez vous": "",
        "Combien de participants etaient presents": "une vingtaine",
        "Indiquez le lieu et la date de votre reunion": "31/02/2019",
        "Sur quel s theme s votre reunion a t elle porte": "",
        "Code postal": "Non renseigné",
        "Code département": "1",
        Ville: "Non renseigné",
      }),
    );
    expect(parsed?.postalCode).toBeNull();
    expect(parsed?.departmentCode).toBe("01");
    expect(parsed?.meetingReport).toMatchObject({
      authorRole: null,
      participantCount: null,
      meetingDate: null,
      themes: [],
      municipalityName: null,
    });
  });

  it("prend le département du code postal si le code département manque", () => {
    expect(
      reader.parse(row({ "Code département": "Non renseigné" }))
        ?.departmentCode,
    ).toBe("25");
  });

  it("lit une date sans jour et sans format comme absente", () => {
    expect(
      reader.parse(
        row({
          "Indiquez le lieu et la date de votre reunion": "Non renseignée",
        }),
      )?.meetingReport?.meetingDate,
    ).toBeNull();
  });

  it("n'importe ni les brouillons ni les comptes rendus modérés", () => {
    expect(reader.parse(row({ Brouillon: "Oui" }))).toBeNull();
    expect(
      reader.parse(row({ "Motif de modération": "Document non lisible" })),
    ).toBeNull();
  });

  it("refuse un thème ou un rôle inconnu", () => {
    expect(() =>
      reader.parse(
        row({ "Sur quel s theme s votre reunion a t elle porte": "Climat" }),
      ),
    ).toThrow("thème inconnu : « Climat »");
    expect(() => reader.parse(row({ "Etiez vous": "spectateur" }))).toThrow(
      "rôle inconnu : « spectateur »",
    );
  });
});
