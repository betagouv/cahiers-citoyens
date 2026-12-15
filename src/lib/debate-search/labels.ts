import type { AuthorType, DebateTheme } from "@/debate/contribution";
import { formatNumber } from "@/lib/format";
import type { DebateFilters, DebateFormat } from "./debate-filters";
import type { DebateHit } from "./list-contributions";

export const THEME_LABELS: Record<DebateTheme, string> = {
  democracy_and_citizenship: "La démocratie et la citoyenneté",
  ecological_transition: "La transition écologique",
  state_and_public_services: "L’organisation de l’État et des services publics",
  taxes_and_public_spending: "La fiscalité et les dépenses publiques",
};

export const FORMAT_LABELS: Record<DebateFormat, string> = {
  online_contribution: "Contribution libre",
  local_meeting_report: "Compte rendu de réunion locale",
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

// Les sous-filtres à la suite d'un titre : « , thème « La transition
// écologique », format « Contribution libre » ». Vide sans filtre. Espaces
// insécables : un nom de thème passe souvent à la ligne dans le titre.
export function filtersPhrase({ theme, format }: DebateFilters): string {
  const ofTheme =
    theme === undefined ? "" : `, thème «\u00a0${THEME_LABELS[theme]}\u00a0»`;
  const ofFormat =
    format === undefined
      ? ""
      : `, format «\u00a0${FORMAT_LABELS[format]}\u00a0»`;
  return ofTheme + ofFormat;
}

// Titre de la liste : « 4 contributions du Grand Débat contiennent
// « médecin » à Pontarlier (25) ».
export function debateSummary(
  total: number,
  keyword: string,
  placeLabel: string | undefined,
  filters: DebateFilters = {},
): string {
  const suffix = filtersPhrase(filters);
  const where = placeLabel === undefined ? "" : ` à ${placeLabel}`;
  if (total === 0) {
    return keyword === ""
      ? `Aucune contribution du Grand Débat${where}${suffix}`
      : `Aucune contribution du Grand Débat${where} ne contient « ${keyword} »${suffix}`;
  }
  const contributions =
    total === 1
      ? "1 contribution du Grand Débat"
      : `${formatNumber(total)} contributions du Grand Débat`;
  if (keyword === "") return `${contributions}${where}${suffix}`;
  const verb = total === 1 ? "contient" : "contiennent";
  return `${contributions}${where} ${verb} « ${keyword} »${suffix}`;
}
