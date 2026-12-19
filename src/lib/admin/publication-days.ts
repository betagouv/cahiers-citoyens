import type { DailyPublications } from "./dashboard";

const PARIS_DAY = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Paris",
});

const DAY_MS = 24 * 60 * 60 * 1000;

// Les `days` derniers jours jusqu'à `now`, à l'heure de Paris : un jour sans
// publication vaut zéro, pour que le graphique garde un pas régulier. Les
// jours se comptent sur le calendrier, pas par tranches de 24 h, que le
// changement d'heure décalerait.
export function fillDays(
  rows: DailyPublications[],
  now: Date,
  days: number,
): DailyPublications[] {
  const byDay = new Map(rows.map((row) => [row.day, row]));
  const today = Date.parse(`${PARIS_DAY.format(now)}T00:00:00Z`);
  return Array.from({ length: days }, (_, index) => {
    const day = new Date(today - (days - 1 - index) * DAY_MS)
      .toISOString()
      .slice(0, 10);
    return byDay.get(day) ?? { day, created: 0, replaced: 0 };
  });
}

// Un jour de marge avant le premier jour affiché : `fillDays` écarte le reste.
export function sinceDays(now: Date, days: number): Date {
  return new Date(now.getTime() - days * DAY_MS);
}
