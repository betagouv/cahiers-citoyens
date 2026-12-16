import {
  DEBATE_THEMES,
  type DebateTheme,
  type FormKind,
} from "@/debate/contribution";

// Formats proposés au filtre. `quick_questionnaire` attend que l'équipe décide
// d'importer les questionnaires rapides : la base n'en contient aucun.
export const DEBATE_FORMATS = [
  "online_contribution",
  "local_meeting_report",
] as const satisfies readonly FormKind[];
export type DebateFormat = (typeof DEBATE_FORMATS)[number];

// Les sous-filtres du Grand Débat ; un champ absent ne filtre pas.
export interface DebateFilters {
  theme?: DebateTheme;
  format?: DebateFormat;
}

// Valeurs de `?theme=` et `?format=`. Des liens partagés les portent : ne pas
// les renommer.
export const THEME_SLUGS: Record<DebateTheme, string> = {
  democracy_and_citizenship: "democratie-et-citoyennete",
  ecological_transition: "transition-ecologique",
  state_and_public_services: "etat-et-services-publics",
  taxes_and_public_spending: "fiscalite-et-depenses-publiques",
};

export const FORMAT_SLUGS: Record<DebateFormat, string> = {
  online_contribution: "contribution-libre",
  local_meeting_report: "compte-rendu-de-reunion",
};

// Une valeur absente ou inconnue ne filtre pas.
export function parseDebateFilters(raw: {
  theme?: string;
  format?: string;
}): DebateFilters {
  return {
    theme: DEBATE_THEMES.find((theme) => THEME_SLUGS[theme] === raw.theme),
    format: DEBATE_FORMATS.find(
      (format) => FORMAT_SLUGS[format] === raw.format,
    ),
  };
}

// Les paramètres d'URL des filtres actifs, l'inverse de `parseDebateFilters`.
export function debateFilterParams({
  theme,
  format,
}: DebateFilters): [name: "theme" | "format", value: string][] {
  const params: [name: "theme" | "format", value: string][] = [];
  if (theme !== undefined) params.push(["theme", THEME_SLUGS[theme]]);
  if (format !== undefined) params.push(["format", FORMAT_SLUGS[format]]);
  return params;
}

export function hasDebateFilters(filters: DebateFilters): boolean {
  return debateFilterParams(filters).length > 0;
}
