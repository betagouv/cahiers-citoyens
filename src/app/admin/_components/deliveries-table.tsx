import { Badge } from "@codegouvfr/react-dsfr/Badge";
import { Table } from "@codegouvfr/react-dsfr/Table";
import type { DeliveryRow } from "@/lib/admin/dashboard";
import { DELIVERY_STATUS_LABELS, formatDateTime } from "@/lib/admin/labels";
import type { DeliveryStatus } from "@/ingestion/delivery-status";
import type { IngestError } from "@/ingestion/errors";

export const DELIVERY_SEVERITIES: Record<
  DeliveryStatus,
  "success" | "error" | "info" | "warning"
> = {
  received: "info",
  verifying: "info",
  applying: "info",
  applied: "success",
  rejected: "error",
  failed: "warning",
};

// Au-delà, la liste renvoie au rapport complet envoyé au déposant.
const SHOWN_ERRORS = 50;

// « CC_A · CC_A.json · page 3 », ce qui situe l'erreur.
export function errorPlace({
  notebook,
  file,
  page,
  position,
}: IngestError): string {
  return [
    notebook,
    file,
    page === undefined ? undefined : `page ${page}`,
    position === undefined ? undefined : `position ${position}`,
  ]
    .filter((part) => part !== undefined)
    .join(" · ");
}

function ErrorList({ errors }: { errors: IngestError[] }) {
  if (errors.length === 0) return "0";
  const hidden = errors.length - SHOWN_ERRORS;
  return (
    <details>
      <summary>
        {errors.length} erreur{errors.length > 1 ? "s" : ""}
      </summary>
      <ul className="fr-text--sm fr-mb-0">
        {errors.slice(0, SHOWN_ERRORS).map((error, index) => {
          const place = errorPlace(error);
          return (
            <li key={index}>
              {place !== "" && <strong>{place} : </strong>}
              {error.message} <code>{error.code}</code>
            </li>
          );
        })}
        {hidden > 0 && <li>… et {hidden} autres, dans le rapport du dépôt.</li>}
      </ul>
    </details>
  );
}

export function DeliveriesTable({
  rows,
  caption,
}: {
  rows: DeliveryRow[];
  caption: string;
}) {
  if (rows.length === 0) return <p>Aucun dépôt.</p>;
  return (
    <Table
      caption={caption}
      noCaption
      headers={[
        "Dépôt",
        "Reçu le",
        "Statut",
        "Nouveaux",
        "Remplacés",
        "Inchangés",
        "Erreurs",
      ]}
      data={rows.map((row) => [
        <code key="name">{row.name}</code>,
        formatDateTime(row.receivedAt),
        <Badge
          key="status"
          severity={DELIVERY_SEVERITIES[row.status]}
          small
          noIcon
        >
          {DELIVERY_STATUS_LABELS[row.status]}
        </Badge>,
        row.publishedCount,
        row.replacedCount,
        row.unchangedCount,
        <ErrorList key="errors" errors={row.errors} />,
      ])}
    />
  );
}
