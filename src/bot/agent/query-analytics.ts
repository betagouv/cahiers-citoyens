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
  // Paramètres propres à la méthode (idGoal, flat, filter_limit…).
  params?: Record<string, string>;
}

export type AnalyticsResult =
  | { status: "data"; data: string; truncated: boolean }
  | { status: "error"; error: string };

type AnalyticsError = Extract<AnalyticsResult, { status: "error" }>;

// Un rapport que l'instance propose pour ce site, tiré de
// `API.getReportMetadata` : la liste dépend des modules installés et des
// réglages du site (objectifs, recherche interne…).
export interface CatalogueReport {
  category: string;
  name: string;
  method: string;
  parameters: Record<string, string>;
}

// Le catalogue, et la lecture des seuls rapports qu'il autorise.
export interface AnalyticsReader {
  catalogue: readonly CatalogueReport[];
  run(request: AnalyticsRequest): Promise<AnalyticsResult>;
}

export const MAX_DATA_LENGTH = 8000;
export const DEFAULT_LIMIT = "30";
const TIMEOUT_MS = 20_000;

// Hors catalogue mais permises : des lectures agrégées transverses.
// `API.getProcessedReport` n'y est pas : il lirait n'importe quel module.
const EXTRA_METHODS: ReadonlySet<string> = new Set([
  "API.get",
  "API.getReportMetadata",
  "API.getRowEvolution",
  "API.getSegmentsMetadata",
  "Live.getCounters",
  "Annotations.getAll",
  "Transitions.getTransitionsForPageUrl",
  "Transitions.getTransitionsForPageTitle",
]);

// Jamais, même si l'instance les liste : le détail visite par visite, les
// identifiants d'utilisateurs, les autres sites et l'administration.
const DENIED_MODULES =
  /^(?:Live|UserId|MultiSites|UsersManager|SitesManager)\./;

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

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Le jeton part dans le corps du POST, jamais dans l'adresse. Ne lève
// jamais. Matomo signale une erreur en 200 : `{"result":"error",…}`.
async function callMatomo(
  { apiUrl, siteId, token }: AnalyticsConfig,
  params: Record<string, string>,
  fetch: Fetch,
): Promise<{ status: "json"; json: unknown } | AnalyticsError> {
  const body = new URLSearchParams({
    module: "API",
    format: "JSON",
    idSite: siteId,
    ...params,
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
    if (isObject(json) && json.result === "error") {
      return { status: "error", error: String(json.message) };
    }
    return { status: "json", json };
  } catch (error) {
    return { status: "error", error: errorMessage(error) };
  }
}

function parseReport(entry: unknown): CatalogueReport | undefined {
  if (!isObject(entry)) return undefined;
  const { category, name, module, action, parameters } = entry;
  if (
    typeof category !== "string" ||
    typeof name !== "string" ||
    typeof module !== "string" ||
    typeof action !== "string"
  ) {
    return undefined;
  }
  return {
    category,
    name,
    method: `${module}.${action}`,
    parameters: Object.fromEntries(
      Object.entries(isObject(parameters) ? parameters : {}).map(
        ([key, value]) => [key, String(value)],
      ),
    ),
  };
}

// `apiModule` et `apiAction` (API.getRowEvolution) visent un autre rapport,
// soumis à la même règle.
function refusal(
  { method, params = {} }: AnalyticsRequest,
  catalogue: ReadonlySet<string>,
): string | undefined {
  const reserved = Object.keys(params).find((key) =>
    RESERVED_PARAMS.has(key.toLowerCase()),
  );
  if (reserved !== undefined) return `Paramètre réservé : ${reserved}`;
  const targets =
    params.apiModule === undefined && params.apiAction === undefined
      ? [method]
      : [method, `${params.apiModule}.${params.apiAction}`];
  const denied = targets.find(
    (target) => !EXTRA_METHODS.has(target) && !catalogue.has(target),
  );
  return denied === undefined
    ? undefined
    : `Rapport non disponible : ${denied}. Choisis un rapport du catalogue.`;
}

async function runReport(
  config: AnalyticsConfig,
  catalogue: ReadonlySet<string>,
  request: AnalyticsRequest,
  fetch: Fetch,
): Promise<AnalyticsResult> {
  const refused = refusal(request, catalogue);
  if (refused !== undefined) return { status: "error", error: refused };
  const reply = await callMatomo(
    config,
    {
      method: request.method,
      period: request.period,
      date: request.date,
      filter_limit: DEFAULT_LIMIT,
      ...(request.segment && { segment: request.segment }),
      ...request.params,
    },
    fetch,
  );
  if (reply.status === "error") return reply;
  const data = JSON.stringify(reply.json);
  return {
    status: "data",
    data: truncate(data, MAX_DATA_LENGTH),
    truncated: data.length > MAX_DATA_LENGTH,
  };
}

// Lit le catalogue du site, en français, et rend de quoi lire ses rapports.
// Sans catalogue lisible, l'erreur.
export async function openAnalytics(
  config: AnalyticsConfig,
  fetch: Fetch,
): Promise<{ status: "ready"; reader: AnalyticsReader } | AnalyticsError> {
  const reply = await callMatomo(
    config,
    { method: "API.getReportMetadata", language: "fr" },
    fetch,
  );
  if (reply.status === "error") return reply;
  if (!Array.isArray(reply.json)) {
    return { status: "error", error: "Catalogue de Matomo illisible" };
  }
  const catalogue = reply.json
    .map(parseReport)
    .filter((report) => report !== undefined)
    .filter((report) => !DENIED_MODULES.test(report.method));
  const methods = new Set(catalogue.map((report) => report.method));
  return {
    status: "ready",
    reader: {
      catalogue,
      run: (request) => runReport(config, methods, request, fetch),
    },
  };
}
