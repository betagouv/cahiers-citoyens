import type { DailyPublications } from "@/lib/admin/dashboard";
import { plural, shortDay } from "@/lib/admin/labels";
import { BarChart } from "./bar-chart";

// Les cahiers publiés chaque jour, nouveaux et remplacés empilés.
export function PublicationsChart({ days }: { days: DailyPublications[] }) {
  const totals = days.map(({ created, replaced }) => created + replaced);
  const peak = Math.max(0, ...totals);
  const total = totals.reduce((sum, value) => sum + value, 0);
  const peakDay = days[totals.indexOf(peak)];
  const summary = [
    `${plural(total, "cahier publié", "cahiers publiés")} sur ${days.length} jours`,
    peak > 0 &&
      `au plus ${plural(peak, "cahier", "cahiers")}, le ${shortDay(peakDay.day)}`,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <BarChart
      labels={days.map(({ day }) => shortDay(day))}
      series={[
        { name: "Nouveaux cahiers", values: days.map((d) => d.created) },
        { name: "Cahiers remplacés", values: days.map((d) => d.replaced) },
      ]}
      unit="cahiers"
      summary={`${summary}.`}
    />
  );
}
