import {
  type AnalyticsConfig,
  type MatomoReply,
  callMatomo,
  isObject,
} from "../matomo-api";
import type { Fetch } from "../tchap";

// La page admin lit Matomo avec son propre jeton, en lecture seule : l'app
// du site n'a pas celui de l'assistant. L'instance et le site sont ceux du
// suivi d'audience.
export function parseSiteAnalyticsConfig(
  env: Record<string, string | undefined>,
): AnalyticsConfig | undefined {
  const url = env.NEXT_PUBLIC_MATOMO_URL?.trim();
  const siteId = env.NEXT_PUBLIC_MATOMO_SITE_ID?.trim();
  const token = env.MATOMO_TOKEN?.trim();
  if (!url || !siteId || !token) return undefined;
  return { apiUrl: `${url.replace(/\/+$/, "")}/index.php`, siteId, token };
}

export const ANALYTICS_PERIODS = [7, 30, 90] as const;

export type AnalyticsPeriod = (typeof ANALYTICS_PERIODS)[number];

export function parseAnalyticsPeriod(value: unknown): AnalyticsPeriod {
  return ANALYTICS_PERIODS.find((days) => String(days) === value) ?? 30;
}

export interface DailyCount {
  day: string;
  value: number;
}

export interface RankedRow {
  label: string;
  count: number;
}

export interface SearchAnalytics {
  visits: DailyCount[];
  searches: DailyCount[];
  keywords: RankedRow[];
  noResultKeywords: RankedRow[];
  sources: RankedRow[];
  // « Recherche - Question », « Thème - transition-ecologique »…
  events: RankedRow[];
}

export type AnalyticsOutcome =
  | { status: "ready"; analytics: SearchAnalytics }
  | { status: "error"; error: string };

const TOP = "30";

function numberField(row: Record<string, unknown>, field: string): number {
  const value = Number(row[field]);
  return Number.isFinite(value) ? value : 0;
}

// `{"2026-12-01": {…}, "2026-12-02": []}` : un jour sans donnée vaut 0.
export function parseDaily(json: unknown, field: string): DailyCount[] {
  if (!isObject(json)) return [];
  return Object.entries(json)
    .map(([day, row]) => ({
      day,
      value: isObject(row) ? numberField(row, field) : 0,
    }))
    .sort((a, b) => a.day.localeCompare(b.day));
}

// `[{label, nb_visits, …}]`, du plus fréquent au moins fréquent.
export function parseRanked(json: unknown, field: string): RankedRow[] {
  if (!Array.isArray(json)) return [];
  const rows: unknown[] = json;
  return rows
    .filter(isObject)
    .map((row) => ({
      label: String(row.label),
      count: numberField(row, field),
    }))
    .sort((a, b) => b.count - a.count);
}

function isError(
  reply: MatomoReply,
): reply is Extract<MatomoReply, { status: "error" }> {
  return reply.status === "error";
}

function isJson(
  reply: MatomoReply,
): reply is Extract<MatomoReply, { status: "json" }> {
  return reply.status === "json";
}

// Les rapports de la mesure d'audience des recherches (docs/search-analytics.md)
// sur les `days` derniers jours. Une seule erreur, et rien n'est montré.
export async function readSearchAnalytics(
  config: AnalyticsConfig,
  days: AnalyticsPeriod,
  fetch: Fetch,
): Promise<AnalyticsOutcome> {
  const daily = { period: "day", date: `last${days}` };
  const range = { period: "range", date: `last${days}`, filter_limit: TOP };
  const replies: MatomoReply[] = await Promise.all(
    [
      { method: "VisitsSummary.get", ...daily },
      { method: "Actions.get", ...daily },
      { method: "Actions.getSiteSearchKeywords", ...range },
      { method: "Actions.getSiteSearchNoResultKeywords", ...range },
      { method: "Actions.getSiteSearchCategories", ...range },
      {
        method: "Events.getAction",
        ...range,
        flat: "1",
        secondaryDimension: "eventName",
      },
    ].map((params) => callMatomo(config, params, fetch)),
  );
  const failed = replies.find(isError);
  if (failed !== undefined) return failed;
  const [visits, actions, keywords, noResult, sources, events] = replies
    .filter(isJson)
    .map((reply) => reply.json);
  return {
    status: "ready",
    analytics: {
      visits: parseDaily(visits, "nb_visits"),
      searches: parseDaily(actions, "nb_searches"),
      keywords: parseRanked(keywords, "nb_visits"),
      noResultKeywords: parseRanked(noResult, "nb_visits"),
      sources: parseRanked(sources, "nb_visits"),
      events: parseRanked(events, "nb_events"),
    },
  };
}
