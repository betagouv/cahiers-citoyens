import { Badge } from "@codegouvfr/react-dsfr/Badge";
import type { DeliveryRow } from "@/lib/admin/dashboard";
import {
  DELIVERY_STATUS_LABELS,
  formatDayMonth,
  formatTime,
  plural,
} from "@/lib/admin/labels";
import { DELIVERY_SEVERITIES, errorPlace } from "./deliveries-table";

// La première erreur d'un dépôt refusé, ou ce qu'il a publié.
function Outcome({ row }: { row: DeliveryRow }) {
  const [first] = row.errors;
  if (first !== undefined) {
    // Le dépôt est déjà nommé sur la ligne : son nom ne situe rien.
    const place = errorPlace(
      first.file === row.name ? { ...first, file: undefined } : first,
    );
    const others = row.errors.length - 1;
    return (
      <p className="fr-message fr-message--error fr-mb-0 col-span-2 col-start-2">
        {place === "" ? first.message : `${place} : ${first.message}`}
        {others > 0 && ` (et ${plural(others, "autre", "autres")})`}
      </p>
    );
  }
  return (
    <p className="fr-hint-text fr-mb-0 col-span-2 col-start-2">
      {[
        plural(row.publishedCount, "nouveau", "nouveaux"),
        plural(row.replacedCount, "remplacé", "remplacés"),
        plural(row.unchangedCount, "inchangé", "inchangés"),
      ].join(" · ")}
    </p>
  );
}

// Les derniers dépôts en quelques lignes ; le détail est sur /admin/depots.
export function DeliveriesFeed({ rows }: { rows: DeliveryRow[] }) {
  if (rows.length === 0) return <p className="fr-mt-2w">Aucun dépôt.</p>;
  return (
    <ul className="fr-raw-list">
      {rows.map((row) => (
        <li
          key={row.id}
          className="grid grid-cols-[auto_1fr_auto] items-baseline gap-x-4 gap-y-1 border-0 border-b border-solid border-[var(--border-default-grey)] py-3"
        >
          <Badge severity={DELIVERY_SEVERITIES[row.status]} small noIcon>
            {DELIVERY_STATUS_LABELS[row.status]}
          </Badge>
          <span className="break-all">{row.name}</span>
          <span className="fr-hint-text">
            {formatDayMonth(row.receivedAt)} {formatTime(row.receivedAt)}
          </span>
          <Outcome row={row} />
        </li>
      ))}
    </ul>
  );
}
