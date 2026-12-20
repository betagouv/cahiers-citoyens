import type { AuthorType, DebateTheme } from "@/debate/contribution";
import type { DebateHit } from "./list-contributions";

export const THEME_LABELS: Record<DebateTheme, string> = {
  democracy_and_citizenship: "La démocratie et la citoyenneté",
  ecological_transition: "La transition écologique",
  state_and_public_services: "L’organisation de l’État et des services publics",
  taxes_and_public_spending: "La fiscalité et les dépenses publiques",
};

export const AUTHOR_TYPE_LABELS: Record<AuthorType, string> = {
  citizen: "Citoyen / Citoyenne",
  elected_official_or_institution: "Élu / élue et Institution",
  non_profit_organization: "Organisation à but non lucratif",
  for_profit_organization: "Organisation à but lucratif",
};

const DATE = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "long",
  timeZone: "Europe/Paris",
});

// « 14 février 2019 », à l'heure de Paris.
export function formatDebateDate(date: Date): string {
  return DATE.format(date);
}

const DAY = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "long",
  timeZone: "UTC",
});

// Le dernier maillon du pied de carte : « n° 3-2098 », « Réunion du 25 février
// 2019 », ou le genre seul faute de mieux.
export function contributionLabel(hit: DebateHit): string {
  if (hit.formKind === "local_meeting_report") {
    return hit.meetingDate === null
      ? "Réunion locale"
      : `Réunion du ${DAY.format(new Date(hit.meetingDate))}`;
  }
  return hit.reference === null ? "Contribution" : `n° ${hit.reference}`;
}
