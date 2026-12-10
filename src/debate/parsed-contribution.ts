import type {
  AuthorType,
  DebateTheme,
  FormKind,
  MeetingRole,
} from "./contribution";

export interface DebateForm {
  id: string;
  kind: FormKind;
  theme: DebateTheme | null;
  title: string;
}

export interface DebateQuestion {
  id: string;
  formId: string;
  position: number;
  title: string;
}

export interface ParsedAnswer {
  questionId: string;
  text: string | null;
  choices: string[];
}

export interface ParsedMeetingReport {
  authorRole: MeetingRole | null;
  participantCount: number | null;
  meetingDate: string | null;
  themes: DebateTheme[];
  municipalityName: string | null;
  eventUrl: string | null;
  photos: string | null;
  video: string | null;
  documents: string | null;
}

// Une ligne de l'export, prête à écrire. Les horodatages restent ceux de
// l'export (« 2019-01-29 17:57:45 », heure de Paris) : la base les convertit.
export interface ParsedContribution {
  id: string;
  formId: string;
  reference: string | null;
  title: string | null;
  authorId: string | null;
  authorType: AuthorType | null;
  postalCode: string | null;
  departmentCode: string | null;
  createdAt: string;
  publishedAt: string | null;
  updatedAt: string | null;
  answers: ParsedAnswer[];
  meetingReport: ParsedMeetingReport | null;
}

// Lit les lignes d'un fichier de l'export, une fois son en-tête connu.
export interface ContributionReader {
  questions: DebateQuestion[];
  // `null` pour une ligne qui n'est pas importée.
  parse(row: string[]): ParsedContribution | null;
}
