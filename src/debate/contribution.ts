// Contributions du Grand Débat national (export open data de la plateforme) :
// contributions en ligne et questionnaires rapides des quatre thèmes, et
// comptes rendus de réunions d'initiative locale.

export const DEBATE_THEMES = [
  "democracy_and_citizenship",
  "ecological_transition",
  "state_and_public_services",
  "taxes_and_public_spending",
] as const;

export type DebateTheme = (typeof DEBATE_THEMES)[number];

// `online_contribution` : questions ouvertes d'un thème. `quick_questionnaire` :
// questions fermées du même thème. `local_meeting_report` : compte rendu d'une
// réunion, qui peut porter sur plusieurs thèmes.
export const FORM_KINDS = [
  "online_contribution",
  "quick_questionnaire",
  "local_meeting_report",
] as const;

export type FormKind = (typeof FORM_KINDS)[number];

export const AUTHOR_TYPES = [
  "citizen",
  "elected_official_or_institution",
  "non_profit_organization",
  "for_profit_organization",
] as const;

export type AuthorType = (typeof AUTHOR_TYPES)[number];

export const MEETING_ROLES = ["organizer", "participant"] as const;

export type MeetingRole = (typeof MEETING_ROLES)[number];
