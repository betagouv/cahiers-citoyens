import { Table } from "@codegouvfr/react-dsfr/Table";
import type { RankedRow } from "@/lib/admin/search-analytics";
import { formatNumber } from "@/lib/format";

// Un classement, chaque ligne avec une barre proportionnelle à la première.
export function RankedTable({
  caption,
  rows,
  labelHeader,
  countHeader,
  empty,
}: {
  caption: string;
  rows: RankedRow[];
  labelHeader: string;
  countHeader: string;
  empty: string;
}) {
  if (rows.length === 0) return <p>{empty}</p>;
  const top = Math.max(1, ...rows.map(({ count }) => count));
  return (
    <Table
      caption={caption}
      noCaption
      headers={[labelHeader, countHeader]}
      data={rows.map(({ label, count }) => [
        label,
        <span
          key="count"
          style={{ display: "flex", alignItems: "center", gap: 8 }}
        >
          <span
            aria-hidden="true"
            style={{
              display: "inline-block",
              height: 10,
              width: `${Math.round((count / top) * 120)}px`,
              background: "var(--background-action-high-blue-france)",
            }}
          />
          {formatNumber(count)}
        </span>,
      ])}
    />
  );
}
