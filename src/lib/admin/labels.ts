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

const PARIS_DAY_MONTH = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  day: "2-digit",
  month: "2-digit",
});

const PARIS_TIME = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  hour: "2-digit",
  minute: "2-digit",
});

// « 17/12 », à l'heure de Paris.
export function formatDayMonth(date: Date): string {
  return PARIS_DAY_MONTH.format(date);
}

// « 15 h 17 », à l'heure de Paris.
export function formatTime(date: Date): string {
  return PARIS_TIME.format(date).replace(":", " h ");
}

const DAY_MS = 24 * 60 * 60 * 1000;

// « moins d’un jour », « 2 jours » : le temps écoulé depuis `since`.
export function elapsedDays(since: Date, now: Date): string {
  const days = Math.floor((now.getTime() - since.getTime()) / DAY_MS);
  return days < 1 ? "moins d’un jour" : plural(days, "jour", "jours");
}

// « Camille » pour camille.dupont@exemple.gouv.fr ; rien quand l'adresse ne
// commence pas par un prénom en lettres.
export function firstNameOf(email: string): string | undefined {
  const [first] = email.split(/[.@_+-]/);
  if (!/^\p{L}{2,}$/u.test(first)) return undefined;
  return first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
}
