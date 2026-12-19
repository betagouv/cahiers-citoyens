import type { DeliveryStatus } from "../../ingestion/delivery-status";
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
