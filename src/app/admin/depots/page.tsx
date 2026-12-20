import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { getDatabase } from "@/db/client";
import {
  listHref,
  pageCount,
  parseListPage,
  sliceOf,
} from "@/lib/admin/admin-query";
import { readOverview, readRecentDeliveries } from "@/lib/admin/dashboard";
import { plural } from "@/lib/admin/labels";
import { formatNumber } from "@/lib/format";
import { AdminHero } from "../_components/admin-hero";
import { AdminPagination } from "../_components/admin-pagination";
import { DeliveriesTable } from "../_components/deliveries-table";

export const metadata: Metadata = {
  title: "Dépôts - Administration",
  robots: { index: false, follow: false },
};

const PAGE_SIZE = 20;
const PATH = "/admin/depots";

async function Deliveries({
  searchParams,
}: Pick<PageProps<"/admin/depots">, "searchParams">) {
  await connection();
  const page = parseListPage(await searchParams);
  const db = getDatabase();
  const [overview, rows] = await Promise.all([
    readOverview(db),
    readRecentDeliveries(db, sliceOf(page, PAGE_SIZE)),
  ]);
  const pages = pageCount(overview.deliveries, PAGE_SIZE);
  return (
    <>
      <p className="fr-text--lg">
        {plural(overview.deliveries, "dépôt reçu", "dépôts reçus")}, dont{" "}
        {formatNumber(overview.troubledDeliveries)} refusés ou en échec.
      </p>
      <DeliveriesTable
        caption={`Dépôts reçus, page ${page} sur ${pages}`}
        rows={rows}
      />
      <AdminPagination
        count={pages}
        current={page}
        href={(target) => listHref(PATH, target)}
      />
    </>
  );
}

// Chaque dépôt reçu, ce qu'il a publié et le détail de ses erreurs.
export default function Page({ searchParams }: PageProps<"/admin/depots">) {
  return (
    <>
      <AdminHero
        title="Dépôts"
        lead="Chaque dépôt reçu, ce qu’il a publié et le détail de ses erreurs."
        current={PATH}
      />
      <div className="fr-container fr-py-6w">
        <Suspense fallback={<p>Chargement…</p>}>
          <Deliveries searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}
