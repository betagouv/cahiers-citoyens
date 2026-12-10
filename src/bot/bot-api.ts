import {
  HIDE_PAGE_RESULTS,
  SHOW_PAGE_RESULTS,
} from "../ingestion/page-visibility";
import { BOT_API_PATHS } from "../lib/bot-api/contract";
import type { RequestOptions } from "../lib/tchap";
import type { BotDeps, ReportStatusResult } from "./bot-deps";
import type { DeliveryOffer } from "./delivery-transfer";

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
  | "hidePage"
  | "showPage"
  | "setReportStatus"
  | "recordAudit"
  | "writeCryptoState"
  | "offerDelivery"
  | "notifyDelivery"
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

function isHttpUrl(value: unknown): value is string {
  return (
    typeof value === "string" &&
    URL.canParse(value) &&
    ["https:", "http:"].includes(new URL(value).protocol)
  );
}

function parseOffer(json: unknown): DeliveryOffer {
  if (
    typeof json === "object" &&
    json !== null &&
    "delivery" in json &&
    typeof json.delivery === "string" &&
    "upload_url" in json &&
    isHttpUrl(json.upload_url) &&
    "report_url" in json &&
    isHttpUrl(json.report_url)
  ) {
    return {
      kind: "offered",
      delivery: json.delivery,
      uploadUrl: json.upload_url,
      reportUrl: json.report_url,
    };
  }
  throw new Error("API du site : réponse inattendue");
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
    // Statuts hors 2xx que l'appelant lit lui-même.
    expected: readonly number[] = [],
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
    if (!response.ok && !expected.includes(response.status)) {
      throw new Error(`API du site en ${response.status}`);
    }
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
    async writeCryptoState({ token, device }) {
      await call("PUT", BOT_API_PATHS.cryptoState, { token, ...device });
    },
    async offerDelivery() {
      const response = await call("POST", BOT_API_PATHS.deliveries, {}, [409]);
      if (response.status === 409) return { kind: "taken" };
      return parseOffer(await response.json());
    },
    async notifyDelivery() {
      await call("POST", BOT_API_PATHS.deliveryNotify, {});
    },
  };
}
