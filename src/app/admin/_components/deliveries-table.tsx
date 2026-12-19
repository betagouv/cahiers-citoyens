import { Badge } from "@codegouvfr/react-dsfr/Badge";
import { Table } from "@codegouvfr/react-dsfr/Table";
import type { DeliveryRow } from "@/lib/admin/dashboard";
import { DELIVERY_STATUS_LABELS, formatDateTime } from "@/lib/admin/labels";
import type { DeliveryStatus } from "@/ingestion/delivery-status";

const SEVERITIES: Record<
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

export function DeliveriesTable({ rows }: { rows: DeliveryRow[] }) {
  if (rows.length === 0) return <p>Aucun dépôt reçu.</p>;
  return (
    <Table
      caption="Derniers dépôts reçus"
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
        <Badge key="status" severity={SEVERITIES[row.status]} small noIcon>
          {DELIVERY_STATUS_LABELS[row.status]}
        </Badge>,
        row.publishedCount,
        row.replacedCount,
        row.unchangedCount,
        row.errorCount,
      ])}
    />
  );
}
