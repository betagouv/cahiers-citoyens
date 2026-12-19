import type { Overview } from "@/lib/admin/dashboard";
import { formatNumber } from "@/lib/format";

export function OverviewTiles({ overview }: { overview: Overview }) {
  const tiles: [string, number][] = [
    ["Cahiers en ligne", overview.publishedNotebooks],
    ["Cahiers retirés", overview.withdrawnNotebooks],
    ["Pages en ligne", overview.visiblePages],
    ["Pages masquées", overview.hiddenPages],
    ["Signalements à traiter", overview.openReports],
    ["Signalements traités", overview.handledReports],
    ["Dépôts reçus", overview.deliveries],
    ["Dépôts refusés ou en échec", overview.troubledDeliveries],
  ];
  return (
    <dl className="fr-grid-row fr-grid-row--gutters fr-mb-4w">
      {tiles.map(([label, value]) => (
        <div key={label} className="fr-col-6 fr-col-md-3">
          <div
            className="fr-p-2w"
            style={{ border: "1px solid var(--border-default-grey)" }}
          >
            <dt className="fr-text--sm fr-mb-1v">{label}</dt>
            <dd className="fr-h3 fr-m-0">{formatNumber(value)}</dd>
          </div>
        </div>
      ))}
    </dl>
  );
}
