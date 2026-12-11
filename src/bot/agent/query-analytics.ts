import type { Fetch } from "../../lib/tchap";
import { errorMessage } from "../respond";
import { truncate } from "../truncate";

// L'API Reporting de Matomo, avec un jeton qui n'a que le droit de lecture
// (« view ») sur le site.
export interface AnalyticsConfig {
  apiUrl: string;
  siteId: string;
  token: string;
}

export const PERIODS = ["day", "week", "month", "year", "range"] as const;

export interface AnalyticsRequest {
  method: string;
  period: (typeof PERIODS)[number];
  date: string;
  segment?: string;
  // Paramètres propres à la méthode (pageUrl, flat, filter_limit…).
  params?: Record<string, string>;
}

export type AnalyticsResult =
  | { status: "data"; data: string; truncated: boolean }
  | { status: "error"; error: string };

export const MAX_DATA_LENGTH = 8000;
export const DEFAULT_LIMIT = "30";
const TIMEOUT_MS = 20_000;

// Des rapports agrégés seulement. Hors liste : la gestion des comptes, des
// sites et le détail visite par visite (`Live.getLastVisitsDetails`).
const ALLOWED_METHOD =
  /^(?:(?:VisitsSummary|Actions|Referrers|UserCountry|UserLanguage|DevicesDetection|DevicePlugins|Resolution|VisitTime|VisitorInterest|VisitFrequency|Events|Contents|Goals|PagePerformance|Transitions)\.get\w*|API\.(?:get|getProcessedReport|getReportMetadata|getSegmentsMetadata)|Live\.getCounters)$/;

// Fixés par l'assistant, jamais par le modèle.
const RESERVED_PARAMS = new Set([
  "module",
  "method",
  "format",
  "idsite",
  "token_auth",
  "period",
  "date",
  "segment",
  "urls",
]);

function methodRefusal(method: string): string | undefined {
  return ALLOWED_METHOD.test(method)
    ? undefined
    : `Méthode non autorisée : ${method}. Seuls les rapports agrégés se lisent.`;
}

function readEnv(
  env: Record<string, string | undefined>,
  name: string,
): string | undefined {
  const value = env[name]?.trim();
  return value === "" ? undefined : value;
}

// `undefined` s'il manque l'une des trois variables : l'assistant n'a alors
// pas l'outil.
export function parseAnalyticsConfig(
  env: Record<string, string | undefined>,
): AnalyticsConfig | undefined {
  const url = readEnv(env, "BOT_MATOMO_URL");
  const siteId = readEnv(env, "BOT_MATOMO_SITE_ID");
  const token = readEnv(env, "BOT_MATOMO_TOKEN");
  if (url === undefined || siteId === undefined || token === undefined) {
    return undefined;
  }
  return { apiUrl: `${url.replace(/\/+$/, "")}/index.php`, siteId, token };
}

export function describeAnalyticsRequest({
  method,
  period,
  date,
  segment,
  params,
}: AnalyticsRequest): string {
  const extra = Object.entries({ ...params, ...(segment && { segment }) })
    .map(([key, value]) => ` ${key}=${value}`)
    .join("");
  return `matomo ${method} period=${period} date=${date}${extra}`;
}

// Le jeton part dans le corps du POST, jamais dans l'adresse. Ne lève
// jamais : l'erreur revient au modèle pour qu'il corrige sa demande.
export async function runAnalyticsQuery(
  { apiUrl, siteId, token }: AnalyticsConfig,
  request: AnalyticsRequest,
  fetch: Fetch,
): Promise<AnalyticsResult> {
  const refusal = methodRefusal(request.method);
  if (refusal !== undefined) return { status: "error", error: refusal };
  const params = Object.entries(request.params ?? {});
  const reserved = params.find(([key]) =>
    RESERVED_PARAMS.has(key.toLowerCase()),
  );
  if (reserved !== undefined) {
    return { status: "error", error: `Paramètre réservé : ${reserved[0]}` };
  }
  const body = new URLSearchParams({
    module: "API",
    method: request.method,
    format: "JSON",
    idSite: siteId,
    period: request.period,
    date: request.date,
    filter_limit: DEFAULT_LIMIT,
    ...(request.segment && { segment: request.segment }),
    ...Object.fromEntries(params),
    token_auth: token,
  });
  try {
    const response = await fetch(apiUrl, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      return { status: "error", error: `Matomo en ${response.status}` };
    }
    const json: unknown = await response.json();
    if (isMatomoError(json)) return { status: "error", error: json.message };
    const data = JSON.stringify(json);
    return {
      status: "data",
      data: truncate(data, MAX_DATA_LENGTH),
      truncated: data.length > MAX_DATA_LENGTH,
    };
  } catch (error) {
    return { status: "error", error: errorMessage(error) };
  }
}

// Matomo signale une erreur en 200 : `{"result":"error","message":"…"}`.
function isMatomoError(
  json: unknown,
): json is { result: "error"; message: string } {
  return (
    typeof json === "object" &&
    json !== null &&
    "result" in json &&
    json.result === "error" &&
    "message" in json &&
    typeof json.message === "string"
  );
}
