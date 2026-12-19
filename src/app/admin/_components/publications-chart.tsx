import type { DailyPublications } from "@/lib/admin/dashboard";

const WIDTH = 720;
const HEIGHT = 220;
const MARGIN = { top: 12, right: 8, bottom: 28, left: 36 };
const PLOT_WIDTH = WIDTH - MARGIN.left - MARGIN.right;
const PLOT_HEIGHT = HEIGHT - MARGIN.top - MARGIN.bottom;

const CREATED_COLOR = "var(--background-action-high-blue-france)";
const REPLACED_COLOR = "var(--background-action-low-blue-france-active)";

// « 01/12 » pour « 2026-12-01 ».
function shortDay(day: string): string {
  return `${day.slice(8, 10)}/${day.slice(5, 7)}`;
}

// « 1 cahier », « 4 cahiers » : `one` et `many` sont les deux formes.
function plural(count: number, one: string, many: string): string {
  return `${count} ${count > 1 ? many : one}`;
}

function Bars({ days, max }: { days: DailyPublications[]; max: number }) {
  const step = PLOT_WIDTH / days.length;
  const barWidth = Math.max(step - 4, 2);
  return days.map(({ day, created, replaced }, index) => {
    const x = MARGIN.left + index * step + (step - barWidth) / 2;
    const createdHeight = (created / max) * PLOT_HEIGHT;
    const replacedHeight = (replaced / max) * PLOT_HEIGHT;
    const base = MARGIN.top + PLOT_HEIGHT;
    return (
      <g key={day}>
        <title>{`${shortDay(day)} : ${plural(created, "nouveau cahier", "nouveaux cahiers")}, ${plural(replaced, "cahier remplacé", "cahiers remplacés")}`}</title>
        <rect
          x={x}
          y={base - createdHeight}
          width={barWidth}
          height={createdHeight}
          fill={CREATED_COLOR}
        />
        <rect
          x={x}
          y={base - createdHeight - replacedHeight}
          width={barWidth}
          height={replacedHeight}
          fill={REPLACED_COLOR}
        />
        {index % 7 === days.length % 7 && (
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

function Legend() {
  return (
    <ul className="fr-tags-group fr-mt-1w" aria-hidden="true">
      {[
        ["Nouveaux cahiers", CREATED_COLOR],
        ["Cahiers remplacés", REPLACED_COLOR],
      ].map(([label, color]) => (
        <li
          key={label}
          className="fr-mr-3w fr-text--sm"
          style={{ listStyle: "none" }}
        >
          <span
            style={{
              display: "inline-block",
              width: 12,
              height: 12,
              background: color,
              marginRight: 6,
            }}
          />
          {label}
        </li>
      ))}
    </ul>
  );
}

// Barres empilées des cahiers publiés chaque jour. Le résumé écrit sert de
// nom à l'image, et chaque barre a son infobulle.
export function PublicationsChart({ days }: { days: DailyPublications[] }) {
  const totals = days.map(({ created, replaced }) => created + replaced);
  const peak = Math.max(0, ...totals);
  const max = Math.max(1, peak);
  const total = totals.reduce((sum, value) => sum + value, 0);
  const summary = `${plural(total, "cahier publié", "cahiers publiés")} sur ${days.length} jours, au plus ${plural(peak, "cahier", "cahiers")} par jour.`;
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
          y1={MARGIN.top + PLOT_HEIGHT}
          y2={MARGIN.top + PLOT_HEIGHT}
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
        <text
          x={MARGIN.left - 6}
          y={MARGIN.top + PLOT_HEIGHT}
          textAnchor="end"
          fontSize="11"
          fill="currentColor"
        >
          0
        </text>
        <Bars days={days} max={max} />
      </svg>
      <Legend />
      <figcaption className="fr-text--sm fr-mb-0">{summary}</figcaption>
    </figure>
  );
}
