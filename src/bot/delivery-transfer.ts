import type { PlanCounts } from "../ingestion/plan";
import type { RequestOptions } from "../lib/tchap";

// Échanges avec le stockage par les URL signées que donne le site. Une URL
// signée vaut un accès : elle n'apparaît dans aucune erreur ni aucun log.

// Les URL signées du dépôt de la minute, ou `taken` si un dépôt de la même
// minute existe déjà.
export type DeliveryOffer =
  | { kind: "offered"; delivery: string; uploadUrl: string; reportUrl: string }
  | { kind: "taken" };

// Ce que l'assistant lit du rapport `reports/<nom>.json` : de quoi rédiger le
// résultat dans Tchap. Les messages d'erreur viennent du contenu du ZIP.
export interface DeliveryReportError {
  message: string;
  notebook?: string;
  page?: number;
}

export type DeliveryReport =
  | { status: "applied"; notebooks: PlanCounts }
  | { status: "rejected"; errors: DeliveryReportError[] }
  | { status: "failed" };

const INVALID_REPORT = "Rapport de dépôt invalide";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function parseCounts(value: unknown): PlanCounts {
  if (
    isRecord(value) &&
    isCount(value.published) &&
    isCount(value.replaced) &&
    isCount(value.unchanged)
  ) {
    const { published, replaced, unchanged } = value;
    return { published, replaced, unchanged };
  }
  throw new Error(INVALID_REPORT);
}

function parseError(value: unknown): DeliveryReportError {
  if (!isRecord(value) || typeof value.message !== "string") {
    throw new Error(INVALID_REPORT);
  }
  const { message, notebook, page } = value;
  return {
    message,
    ...(typeof notebook === "string" ? { notebook } : {}),
    ...(isCount(page) ? { page } : {}),
  };
}

export function parseDeliveryReport(json: unknown): DeliveryReport {
  if (!isRecord(json)) throw new Error(INVALID_REPORT);
  switch (json.status) {
    case "applied":
      return { status: "applied", notebooks: parseCounts(json.notebooks) };
    case "rejected":
      if (!Array.isArray(json.errors)) throw new Error(INVALID_REPORT);
      return { status: "rejected", errors: json.errors.map(parseError) };
    case "failed":
      return { status: "failed" };
    default:
      throw new Error(INVALID_REPORT);
  }
}

// Le PUT signé n'exige ni `Content-Type` ni somme de contrôle.
export async function uploadDelivery(
  uploadUrl: string,
  bytes: Uint8Array<ArrayBuffer>,
  { fetch, timeoutMs = 120_000 }: RequestOptions,
): Promise<void> {
  const response = await fetch(uploadUrl, {
    method: "PUT",
    body: bytes,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`Stockage en ${response.status}`);
}

// `undefined` tant que le rapport n'est pas écrit : selon ses droits, le
// stockage répond alors 404 ou 403.
export async function fetchDeliveryReport(
  reportUrl: string,
  { fetch, timeoutMs = 10_000 }: RequestOptions,
): Promise<DeliveryReport | undefined> {
  const response = await fetch(reportUrl, {
    method: "GET",
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (response.status === 404 || response.status === 403) return undefined;
  if (!response.ok) throw new Error(`Stockage en ${response.status}`);
  return parseDeliveryReport(await response.json());
}
