import { errorMessage } from "../ingestion/error-message";
import type { Fetch } from "./tchap";

// L'API Reporting de Matomo, avec un jeton qui n'a que le droit de lecture
// (« view ») sur le site.
export interface AnalyticsConfig {
  apiUrl: string;
  siteId: string;
  token: string;
}

export type MatomoReply =
  { status: "json"; json: unknown } | { status: "error"; error: string };

const TIMEOUT_MS = 20_000;

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Le jeton part dans le corps du POST, jamais dans l'adresse. Ne lève
// jamais. Matomo signale une erreur en 200 : `{"result":"error",…}`.
export async function callMatomo(
  { apiUrl, siteId, token }: AnalyticsConfig,
  params: Record<string, string>,
  fetch: Fetch,
): Promise<MatomoReply> {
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
