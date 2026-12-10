import type { AuthorType, DebateTheme } from "@/debate/contribution";
import { formatNumber } from "@/lib/format";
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

// « Contribution 4-00001 », ou « Compte rendu de réunion » sans référence.
export function contributionLabel(hit: DebateHit): string {
  if (hit.formKind === "local_meeting_report") return "Compte rendu de réunion";
  return hit.reference === null
    ? "Contribution"
    : `Contribution ${hit.reference}`;
}

// Titre de la liste : « 4 contributions du Grand Débat contiennent
// « médecin » à Pontarlier (25) ».
export function debateSummary(
  total: number,
  keyword: string,
  placeLabel: string | undefined,
): string {
  const where = placeLabel === undefined ? "" : ` à ${placeLabel}`;
  if (total === 0) {
    return keyword === ""
      ? `Aucune contribution du Grand Débat${where}`
      : `Aucune contribution du Grand Débat${where} ne contient « ${keyword} »`;
  }
  const contributions =
    total === 1
      ? "1 contribution du Grand Débat"
      : `${formatNumber(total)} contributions du Grand Débat`;
  if (keyword === "") return `${contributions}${where}`;
  const verb = total === 1 ? "contient" : "contiennent";
  return `${contributions}${where} ${verb} « ${keyword} »`;
}
