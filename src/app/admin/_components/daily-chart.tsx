import type { DailyCount } from "@/lib/admin/search-analytics";
import { plural, shortDay } from "@/lib/admin/labels";
import { BarChart } from "./bar-chart";

// Une barre par jour ; le résumé écrit dit le total et le pic.
export function DailyChart({
  days,
  unit: [one, many],
}: {
  days: DailyCount[];
  // Les deux formes du nom compté : « visite », « visites ».
  unit: [string, string];
}) {
  const peak = Math.max(0, ...days.map(({ value }) => value));
  const total = days.reduce((sum, { value }) => sum + value, 0);
  return (
    <BarChart
      labels={days.map(({ day }) => shortDay(day))}
      series={[{ name: many, values: days.map(({ value }) => value) }]}
      unit={many}
      summary={`${plural(total, one, many)} sur ${days.length} jours, au plus ${plural(peak, one, many)} par jour.`}
    />
  );
}
