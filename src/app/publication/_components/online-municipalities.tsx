import type { ReactNode } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { Pagination } from "@codegouvfr/react-dsfr/Pagination";
import { Table } from "@codegouvfr/react-dsfr/Table";
import { DepartmentMap } from "@/app/_components/department-map";
import { MapLegend, readDebateCounts } from "@/app/_components/online-section";
import type { DebateCounts } from "@/lib/debate-search/debate-departments";
import { MAP_SIZE } from "@/lib/department-map-size";
import type { OnlineDepartment } from "@/lib/departments";
import { formatNumber } from "@/lib/format";
import { listOnlineDepartments } from "@/lib/online-departments";
import {
  type OnlineMunicipality,
  listOnlineMunicipalities,
  municipalitiesPage,
} from "@/lib/online-municipalities";
import { publicationSummary } from "@/lib/online-summary";
import { parsePageNumber } from "@/lib/page-number";

const MUNICIPALITIES_CSV_HREF = "/publication/communes-en-ligne.csv";

// Grand écran : la liste sur la grille, la carte de l'accueil collée à droite
// et débordant de 80 px dans la marge, comme sur la maquette en 1 440 px
// (`(1 280 px - largeur) / 2`, jamais positif).
function PublicationLayout({ list, map }: { list: ReactNode; map: ReactNode }) {
  return (
    <div className="fr-container fr-pt-4w fr-pb-6w">
      <div className="grid grid-cols-1 gap-8 lg:mr-[min(0px,calc((1280px-100vw)/2))] lg:grid-cols-[minmax(0,1fr)_27.5rem] lg:gap-12">
        <div className="min-w-0">{list}</div>
        <div className="lg:sticky lg:top-8 lg:self-start">
          {map}
          <MapLegend />
        </div>
      </div>
    </div>
  );
}

// La maquette : légende en 16/24, cellules MD de 40 px (8 px en haut et en
// bas, au lieu des 16 px du DSFR), trois colonnes égales. Sur mobile, 12 px
// sur les côtés, et « Département » jamais coupé au milieu du mot.
const TABLE_CLASSES =
  "fr-mb-0 [&_caption]:text-base [&_caption]:leading-6 [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2 [&_th]:[overflow-wrap:normal] md:[&_td]:px-4 md:[&_th]:px-4";

function municipalityRow(municipality: OnlineMunicipality): ReactNode[] {
  return [
    <Link
      key="name"
      className="text-[var(--text-action-high-blue-france)]"
      href={`/search?place=${municipality.inseeCode}`}
    >
      {municipality.name}
    </Link>,
    `${municipality.departmentName} (${municipality.departmentCode})`,
    formatNumber(municipality.notebookCount),
  ];
}

function pageHref(page: number): string {
  return page === 1 ? "/publication" : `/publication?page=${page}`;
}

function MunicipalitiesTable({
  municipalities,
  requestedPage,
}: {
  municipalities: readonly OnlineMunicipality[];
  requestedPage: number;
}) {
  const { rows, page, pageCount } = municipalitiesPage(
    municipalities,
    requestedPage,
  );
  return (
    <>
      <Table
        className={TABLE_CLASSES}
        caption="Communes dont les cahiers sont en ligne"
        headers={["Commune", "Département", "Cahiers en ligne"]}
        data={rows.map(municipalityRow)}
        bordered
        fixed
      />
      {pageCount > 1 && (
        <Pagination
          className="fr-mt-3w"
          count={pageCount}
          defaultPage={page}
          showFirstLast
          getPageLinkProps={(pageNumber) => ({ href: pageHref(pageNumber) })}
        />
      )}
    </>
  );
}

export function OnlineMunicipalitiesView({
  departments,
  municipalities,
  debateCounts = {},
  requestedPage = 1,
}: {
  departments: readonly OnlineDepartment[];
  municipalities: readonly OnlineMunicipality[];
  debateCounts?: DebateCounts;
  requestedPage?: number;
}) {
  const empty = municipalities.length === 0;
  return (
    <PublicationLayout
      list={
        <>
          <div className="fr-mb-3w flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <p className="fr-mb-0 font-bold text-[var(--text-title-grey)]">
              {publicationSummary(departments)}
            </p>
            {!empty && (
              <a
                className="fr-text--sm fr-mb-0"
                href={MUNICIPALITIES_CSV_HREF}
                download
              >
                Télécharger la liste (CSV)
              </a>
            )}
          </div>
          {!empty && (
            <MunicipalitiesTable
              municipalities={municipalities}
              requestedPage={requestedPage}
            />
          )}
        </>
      }
      map={
        <DepartmentMap departments={departments} debateCounts={debateCounts} />
      }
    />
  );
}

export function OnlineMunicipalitiesFallback() {
  return (
    <PublicationLayout
      list={
        <p role="status" className="fr-mb-0">
          Chargement des communes en ligne…
        </p>
      }
      map={<div aria-hidden="true" className={MAP_SIZE} />}
    />
  );
}

function OnlineMunicipalitiesUnavailable() {
  return (
    <PublicationLayout
      list={
        <p className="fr-mb-0">
          La liste des communes en ligne est momentanément indisponible.
        </p>
      }
      map={<DepartmentMap departments={[]} />}
    />
  );
}

async function readPublication(): Promise<
  | { departments: OnlineDepartment[]; municipalities: OnlineMunicipality[] }
  | undefined
> {
  try {
    const [departments, municipalities] = await Promise.all([
      listOnlineDepartments(),
      listOnlineMunicipalities(),
    ]);
    return { departments, municipalities };
  } catch (error) {
    console.error("Publication : communes en ligne illisibles", error);
    return undefined;
  }
}

// `connection` garde la lecture hors du prérendu de `next build`, qui tourne
// sans base. Base injoignable : la page le dit, l'en-tête reste.
export async function OnlineMunicipalities({
  searchParams,
}: Pick<PageProps<"/publication">, "searchParams">) {
  await connection();
  const [{ page }, publication, debateCounts] = await Promise.all([
    searchParams,
    readPublication(),
    readDebateCounts(),
  ]);
  if (publication === undefined) return <OnlineMunicipalitiesUnavailable />;
  return (
    <OnlineMunicipalitiesView
      {...publication}
      debateCounts={debateCounts}
      requestedPage={parsePageNumber(page)}
    />
  );
}
