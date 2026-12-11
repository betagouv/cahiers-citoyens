import {
  HIDE_PAGE_RESULTS,
  SHOW_PAGE_RESULTS,
} from "../ingestion/page-visibility";
import { BOT_API_PATHS, isEpoch } from "../lib/bot-api/contract";
import type { FencedWriteResult } from "../lib/bot-api/epoch-fence";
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
  | "claimEpoch"
  | "writeCryptoState"
  | "writeAllowedRoom"
  | "removeAllowedRoom"
  | "writeRoomRequest"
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

function parseEpoch(json: unknown): number {
  const epoch: unknown =
    typeof json === "object" && json !== null && "epoch" in json
      ? json.epoch
      : undefined;
  if (!isEpoch(epoch)) throw new Error("API du site : réponse inattendue");
  return epoch;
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

// `expected` : les statuts hors 2xx que l'appelant lit lui-même.
type ApiCall = (
  method: "POST" | "PUT" | "DELETE",
  path: string,
  body: unknown,
  expected?: readonly number[],
) => Promise<Response>;

function apiCall(
  config: BotApiConfig,
  { fetch, timeoutMs = 10_000 }: RequestOptions,
): ApiCall {
  const baseUrl = parseBaseUrl(config.baseUrl);
  return async (method, path, body, expected = []) => {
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
  };
}

// 409 : une génération plus récente a pris la main, rien n'est écrit.
async function fencedCall(
  call: ApiCall,
  method: "PUT" | "DELETE",
  path: string,
  body: unknown,
): Promise<FencedWriteResult> {
  const response = await call(method, path, body, [409]);
  return response.status === 409 ? "superseded" : "written";
}

export function createBotApi(
  config: BotApiConfig,
  options: RequestOptions,
): BotApi {
  const call = apiCall(config, options);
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
    async claimEpoch() {
      const response = await call("POST", BOT_API_PATHS.epoch, {});
      return parseEpoch(await response.json());
    },
    writeCryptoState: ({ epoch, token, device }) =>
      fencedCall(call, "PUT", BOT_API_PATHS.cryptoState, {
        epoch,
        token,
        ...device,
      }),
    writeAllowedRoom: (epoch, room) =>
      fencedCall(call, "PUT", BOT_API_PATHS.allowedRooms, { epoch, ...room }),
    removeAllowedRoom: (epoch, roomId) =>
      fencedCall(call, "DELETE", BOT_API_PATHS.allowedRooms, {
        epoch,
        roomId,
      }),
    writeRoomRequest: (epoch, request) =>
      fencedCall(call, "PUT", BOT_API_PATHS.roomRequests, {
        epoch,
        ...request,
      }),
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
