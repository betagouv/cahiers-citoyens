import {
  HIDE_PAGE_RESULTS,
  SHOW_PAGE_RESULTS,
} from "../ingestion/page-visibility";
import { BOT_API_PATHS } from "../lib/bot-api/contract";
import type { RequestOptions } from "../lib/tchap";
import type { BotDeps, ReportStatusResult } from "./bot-deps";

// Client des routes `/api/bot/*` du site, qui font les écritures de
// l'assistant. Le jeton ne doit jamais apparaître dans un log ni une erreur :
// une erreur ne porte que le statut HTTP.
export interface BotApiConfig {
  // Adresse du site, sans chemin : `https://site.example`.
  baseUrl: string;
  token: string;
}

export type BotApi = Pick<
  BotDeps,
  "hidePage" | "showPage" | "setReportStatus" | "recordAudit" | "writeSyncToken"
>;

const INVALID_BASE_URL = "BOT_API_URL doit être une URL http(s)";

function parseBaseUrl(value: string): URL {
  if (!URL.canParse(value)) throw new Error(INVALID_BASE_URL);
  const url = new URL(value);
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error(INVALID_BASE_URL);
  }
  return url;
}

function parseResult<T extends string>(
  json: unknown,
  results: readonly T[],
): T {
  const result: unknown =
    typeof json === "object" && json !== null && "result" in json
      ? json.result
      : undefined;
  const found = results.find((candidate) => candidate === result);
  if (found === undefined) throw new Error("API du site : réponse inattendue");
  return found;
}

function parseStatusResult(json: unknown): ReportStatusResult {
  const result = parseResult(json, ["updated", "not-found"] as const);
  if (result === "not-found") return { result };
  const handledAt: unknown =
    typeof json === "object" && json !== null && "handledAt" in json
      ? json.handledAt
      : undefined;
  if (typeof handledAt !== "string" || Number.isNaN(Date.parse(handledAt))) {
    throw new Error("API du site : réponse inattendue");
  }
  return { result, handledAt: new Date(handledAt) };
}

export function createBotApi(
  config: BotApiConfig,
  { fetch, timeoutMs = 10_000 }: RequestOptions,
): BotApi {
  const baseUrl = parseBaseUrl(config.baseUrl);

  async function call(
    method: "POST" | "PUT",
    path: string,
    body: unknown,
  ): Promise<Response> {
    const response = await fetch(new URL(path, baseUrl).href, {
      method,
      headers: {
        authorization: `Bearer ${config.token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) throw new Error(`API du site en ${response.status}`);
    return response;
  }

  return {
    async hidePage(notebookId, page) {
      const response = await call("POST", BOT_API_PATHS.hidePage, {
        notebookId,
        page,
      });
      return parseResult(await response.json(), HIDE_PAGE_RESULTS);
    },
    async showPage(notebookId, page) {
      const response = await call("POST", BOT_API_PATHS.showPage, {
        notebookId,
        page,
      });
      return parseResult(await response.json(), SHOW_PAGE_RESULTS);
    },
    async setReportStatus(change) {
      const response = await call("POST", BOT_API_PATHS.reportStatus, change);
      return parseStatusResult(await response.json());
    },
    async recordAudit(row) {
      await call("POST", BOT_API_PATHS.audit, row);
    },
    async writeSyncToken(value) {
      await call("PUT", BOT_API_PATHS.syncToken, { value });
    },
  };
}
