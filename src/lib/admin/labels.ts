import type { DeliveryStatus } from "../../ingestion/delivery-status";
import { formatNumber } from "../format";
import type { ReportStatus } from "../page-report/page-report";

export const DELIVERY_STATUS_LABELS: Record<DeliveryStatus, string> = {
  received: "Reçu",
  verifying: "En vérification",
  applying: "En publication",
  applied: "Publié",
  rejected: "Refusé",
  failed: "En échec",
};

export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  open: "À traiter",
  hidden: "Page masquée",
  kept: "Laissée en ligne",
};

const PARIS_DATE_TIME = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  dateStyle: "short",
  timeStyle: "short",
});

// « 09/12/2026 11:00 », à l'heure de Paris.
export function formatDateTime(date: Date): string {
  return PARIS_DATE_TIME.format(date);
}

// « 01/12 » pour « 2026-12-01 ».
export function shortDay(day: string): string {
  return `${day.slice(8, 10)}/${day.slice(5, 7)}`;
}

// « 1 cahier », « 4 cahiers » : `one` et `many` sont les deux formes.
export function plural(count: number, one: string, many: string): string {
  return `${formatNumber(count)} ${count > 1 ? many : one}`;
}
