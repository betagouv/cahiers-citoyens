import type { DailyCount } from "@/lib/admin/search-analytics";
import { plural, shortDay } from "@/lib/admin/labels";

const WIDTH = 720;
const HEIGHT = 200;
const MARGIN = { top: 12, right: 8, bottom: 28, left: 44 };
const PLOT_WIDTH = WIDTH - MARGIN.left - MARGIN.right;
const PLOT_HEIGHT = HEIGHT - MARGIN.top - MARGIN.bottom;
const COLOR = "var(--background-action-high-blue-france)";
// Au plus six dates sous l'axe.
const LABELS = 6;

function Bars({
  days,
  max,
  unit: [one, many],
}: {
  days: DailyCount[];
  max: number;
  unit: [string, string];
}) {
  const step = PLOT_WIDTH / Math.max(1, days.length);
  const barWidth = Math.max(step - 2, 1);
  const every = Math.max(1, Math.ceil(days.length / LABELS));
  const base = MARGIN.top + PLOT_HEIGHT;
  return days.map(({ day, value }, index) => {
    const x = MARGIN.left + index * step + (step - barWidth) / 2;
    const height = (value / max) * PLOT_HEIGHT;
    return (
      <g key={day}>
        <title>{`${shortDay(day)} : ${plural(value, one, many)}`}</title>
        <rect
          x={x}
          y={base - height}
          width={barWidth}
          height={height}
          fill={COLOR}
        />
        {(days.length - 1 - index) % every === 0 && (
          <text
            x={x + barWidth / 2}
            y={HEIGHT - 8}
            textAnchor="middle"
            fontSize="11"
            fill="currentColor"
          >
            {shortDay(day)}
          </text>
        )}
      </g>
    );
  });
}

// Une barre par jour, sa valeur en infobulle. Le résumé écrit sert de nom à
// l'image.
export function DailyBars({
  days,
  unit,
}: {
  days: DailyCount[];
  // Les deux formes du nom compté : « visite », « visites ».
  unit: [string, string];
}) {
  const [one, many] = unit;
  const peak = Math.max(0, ...days.map(({ value }) => value));
  const max = Math.max(1, peak);
  const total = days.reduce((sum, { value }) => sum + value, 0);
  const summary = `${plural(total, one, many)} sur ${days.length} jours, au plus ${plural(peak, one, many)} par jour.`;
  const base = MARGIN.top + PLOT_HEIGHT;
  return (
    <figure className="fr-m-0">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={summary}
        style={{ width: "100%", height: "auto" }}
      >
        <line
          x1={MARGIN.left}
          x2={WIDTH - MARGIN.right}
          y1={base}
          y2={base}
          stroke="currentColor"
          strokeOpacity="0.3"
        />
        <text
          x={MARGIN.left - 6}
          y={MARGIN.top + 4}
          textAnchor="end"
          fontSize="11"
          fill="currentColor"
        >
          {max}
        </text>
        <Bars days={days} max={max} unit={unit} />
      </svg>
      <figcaption className="fr-text--sm fr-mb-0">{summary}</figcaption>
    </figure>
  );
}
