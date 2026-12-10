import { createHash } from "node:crypto";
import type { DebateTheme, MeetingRole } from "./contribution";
import {
  columnIndex,
  optionalText,
  optionalTimestamp,
  requiredTimestamp,
} from "./fields";
import type {
  ContributionReader,
  DebateForm,
  DebateQuestion,
  ParsedMeetingReport,
} from "./parsed-contribution";
import { departmentFromCode, placeFromZipCode } from "./place";

export const MEETING_REPORT_FORM: DebateForm = {
  id: "cr-ril",
  kind: "local_meeting_report",
  theme: null,
  title: "Comptes rendus des réunions d'initiative locale",
};

// Les questions ouvertes du formulaire, sans identifiant dans l'export : la
// colonne et l'intitulé tel que le formulaire le posait.
const QUESTION_COLUMNS = [
  {
    id: "cr-ril/how-it-went",
    column: "Comment la reunion sest elle passee",
    title: "Comment la réunion s'est-elle passée ?",
  },
  {
    id: "cr-ril/findings",
    column:
      "Quels ont ete les constats ou les diagnostics exprimes sur les themes du debat",
    title:
      "Quels ont été les constats ou les diagnostics exprimés sur les thèmes du débat ?",
  },
  {
    id: "cr-ril/proposals",
    column: "Quelles sont les propositions qui ont emerge des discussions",
    title: "Quelles sont les propositions qui ont émergé des discussions ?",
  },
  {
    id: "cr-ril/disagreements",
    column: "Des avis divers voire opposes se sont ils exprimes",
    title: "Des avis divers, voire opposés, se sont-ils exprimés ?",
  },
] as const;

export const MEETING_REPORT_QUESTIONS: DebateQuestion[] = QUESTION_COLUMNS.map(
  ({ id, title }, index) => ({
    id,
    formId: MEETING_REPORT_FORM.id,
    position: index + 1,
    title,
  }),
);

const THEME_LABELS: Record<string, DebateTheme> = {
  "Démocratie et citoyenneté": "democracy_and_citizenship",
  "Transition écologique": "ecological_transition",
  "Organisation de l'Etat et services publics": "state_and_public_services",
  "Fiscalité et dépenses publiques": "taxes_and_public_spending",
};

const ROLE_LABELS: Record<string, MeetingRole> = {
  "organisateur de la réunion": "organizer",
  "participant à la réunion": "participant",
};

function label<T>(labels: Record<string, T>, raw: string, column: string): T {
  const value = labels[raw];
  if (value === undefined) throw new Error(`${column} inconnu : « ${raw} »`);
  return value;
}

function themes(raw: string): DebateTheme[] {
  return raw
    .split(";")
    .filter((name) => name !== "")
    .map((name) => label(THEME_LABELS, name, "thème"));
}

// « Non renseigné », « Non renseignée » : valeur par défaut du formulaire.
function provided(raw: string): string | null {
  const text = optionalText(raw);
  return text === null || text.startsWith("Non renseign") ? null : text;
}

// « 07/03/2019 » en date ISO ; une date impossible reste vide.
function meetingDate(raw: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(raw);
  if (match === null) return null;
  const iso = `${match[3]}-${match[2]}-${match[1]}`;
  const date = new Date(`${iso}T00:00:00Z`);
  return date.toISOString().startsWith(iso) ? iso : null;
}

// Un compte rendu n'a pas d'identifiant : l'empreinte de sa ligne en tient
// lieu, la même à chaque import.
function reportId(row: string[]): string {
  const digest = createHash("sha256").update(JSON.stringify(row)).digest("hex");
  return `cr-ril-${digest.slice(0, 32)}`;
}

function columnIndexes(header: string[]) {
  function at(name: string): number {
    return columnIndex(header, name);
  }
  return {
    createdAt: at("Création"),
    updatedAt: at("Dernière modification"),
    draft: at("Brouillon"),
    title: at("Titre"),
    role: at("Etiez vous"),
    participants: at("Combien de participants etaient presents"),
    eventUrl: at("Renseignez le lien de votre reunion sur la plateforme"),
    date: at("Indiquez le lieu et la date de votre reunion"),
    themes: at("Sur quel s theme s votre reunion a t elle porte"),
    photos: at("Photographies"),
    video: at("Video"),
    documents: at("Documents"),
    postalCode: at("Code postal"),
    departmentCode: at("Code département"),
    city: at("Ville"),
    moderation: at("Motif de modération"),
  };
}

type Columns = ReturnType<typeof columnIndexes>;

function report(row: string[], columns: Columns): ParsedMeetingReport {
  const role = row[columns.role];
  const participants = row[columns.participants];
  return {
    authorRole: role === "" ? null : label(ROLE_LABELS, role, "rôle"),
    participantCount: /^\d+$/.test(participants) ? Number(participants) : null,
    meetingDate: meetingDate(row[columns.date]),
    themes: themes(row[columns.themes]),
    municipalityName: provided(row[columns.city]),
    eventUrl: optionalText(row[columns.eventUrl]),
    photos: optionalText(row[columns.photos]),
    video: optionalText(row[columns.video]),
    documents: optionalText(row[columns.documents]),
  };
}

export function meetingReportReader(
  header: string[],
  departments: ReadonlySet<string>,
): ContributionReader {
  const columns = columnIndexes(header);
  const questions = QUESTION_COLUMNS.map(({ id, column }) => ({
    id,
    index: columnIndex(header, column),
  }));

  return {
    questions: MEETING_REPORT_QUESTIONS,
    // Un brouillon ou un compte rendu modéré n'est pas importé.
    parse(row) {
      if (row[columns.draft] === "Oui" || row[columns.moderation] !== "") {
        return null;
      }
      const place = placeFromZipCode(row[columns.postalCode], departments);
      return {
        id: reportId(row),
        formId: MEETING_REPORT_FORM.id,
        reference: null,
        title: optionalText(row[columns.title]),
        authorId: null,
        authorType: null,
        postalCode: place.postalCode,
        departmentCode:
          departmentFromCode(row[columns.departmentCode], departments) ??
          place.departmentCode,
        createdAt: requiredTimestamp(row[columns.createdAt], "Création"),
        publishedAt: null,
        updatedAt: optionalTimestamp(
          row[columns.updatedAt],
          "Dernière modification",
        ),
        answers: questions.flatMap(({ id, index }) => {
          const text = optionalText(row[index]);
          return text === null ? [] : [{ questionId: id, text, choices: [] }];
        }),
        meetingReport: report(row, columns),
      };
    },
  };
}
