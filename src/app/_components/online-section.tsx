import type { ReactNode } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { fr } from "@codegouvfr/react-dsfr";
import { Tag } from "@codegouvfr/react-dsfr/Tag";
import { DepartmentMap } from "@/app/_components/department-map";
import { MAP_SIZE } from "@/lib/department-map-size";
import { mapPalette } from "@/lib/department-map-style";
import {
  type OnlineDepartment,
  PUBLICATION_STATUSES,
  type PublicationStatus,
  PUBLICATION_STATUS_LABELS,
} from "@/lib/departments";
import {
  type DebateCounts,
  countDebateByDepartment,
} from "@/lib/debate-search/debate-departments";
import { formatNumber } from "@/lib/format";
import { listOnlineDepartments } from "@/lib/online-departments";
import { onlineSummary } from "@/lib/online-summary";
import { areaHref, publishedAreas } from "@/lib/published-areas";

const legendPalette = mapPalette(fr.colors.decisions);

function swatchBackground(status: PublicationStatus): string {
  const { fill } = legendPalette.status[status];
  if (status !== "missing") return fill;
  return `repeating-linear-gradient(-45deg, ${legendPalette.hatch} 0 0.75px, ${fill} 0.75px 3.54px)`;
}

export function MapLegend() {
  return (
    <ul className="fr-raw-list fr-mt-2w flex flex-wrap gap-x-3 gap-y-2 py-2">
      {PUBLICATION_STATUSES.map((status) => (
        <li
          key={status}
          className="fr-text--sm fr-mb-0 flex items-center gap-1"
        >
          <span
            aria-hidden="true"
            className="inline-block size-4 rounded-full border border-solid"
            style={{
              background: swatchBackground(status),
              borderColor:
                status === "online" ? "transparent" : legendPalette.border,
            }}
          />
          {PUBLICATION_STATUS_LABELS[status]}
        </li>
      ))}
    </ul>
  );
}

function PublicationLink() {
  return (
    <Link className={fr.cx("fr-link")} href="/publication">
      Voir l’état de publication de tous les départements
    </Link>
  );
}

function notebookCountText(count: number): string {
  return count === 1 ? "1 cahier" : `${formatNumber(count)} cahiers`;
}

// Une étiquette par zone en ligne, l'outre-mer regroupé.
function AreaTags({
  departments,
}: {
  departments: readonly OnlineDepartment[];
}) {
  const areas = publishedAreas(departments);
  if (areas.length === 0) return <PublicationLink />;
  return (
    <>
      <h3 className="fr-mb-3v text-base leading-6 md:text-lg md:leading-7">
        Lire les cahiers d’un département
      </h3>
      <ul className="fr-raw-list fr-mb-2w fr-mb-md-4w flex flex-wrap gap-2">
        {areas.map((area) => (
          <li key={area.name} className="flex">
            <Tag linkProps={{ href: areaHref(area) }}>
              {`${area.label} · ${notebookCountText(area.notebookCount)}`}
            </Tag>
          </li>
        ))}
      </ul>
      <PublicationLink />
    </>
  );
}

interface OnlineLayoutProps {
  intro: ReactNode;
  map: ReactNode;
  areas?: ReactNode;
}

// Sur mobile, l'ordre du DOM : présentation, carte, puis liste des
// départements ; sur grand écran, la carte occupe seule la colonne de gauche
// et le texte s'aligne en haut de la colonne de droite.
function OnlineLayout({ intro, map, areas }: OnlineLayoutProps) {
  return (
    <section
      aria-labelledby="online-title"
      className="[border-top:1px_solid_var(--border-default-grey)]"
    >
      <div className="fr-container fr-py-5w fr-py-md-9w grid grid-cols-1 gap-4 md:grid-cols-2 md:grid-rows-[auto_1fr] md:gap-x-6 md:gap-y-8">
        <div className="md:col-start-2 md:row-start-1 md:pt-6">
          <h2
            id="online-title"
            className="fr-mb-2w text-2xl leading-8 md:text-[2rem] md:leading-10"
          >
            Ce qui est en ligne
          </h2>
          {intro}
        </div>
        <div className="md:col-start-1 md:row-span-2 md:row-start-1">
          {map}
          <MapLegend />
        </div>
        <div className="md:col-start-2 md:row-start-2">{areas}</div>
      </div>
    </section>
  );
}

// 16/24 sur mobile, 18/28 sur grand écran.
const INTRO_TEXT = "fr-mb-0 md:text-lg md:leading-7";

// « 576 812 contributions du Grand Débat national de 2019 sont aussi
// consultables. » ; rien sans contribution.
function debateSentence(debateCounts: DebateCounts): string {
  const total = Object.values(debateCounts).reduce((sum, n) => sum + n, 0);
  if (total === 0) return "";
  return total === 1
    ? " 1 contribution du Grand Débat national de 2019 est aussi consultable."
    : ` ${formatNumber(total)} contributions du Grand Débat national de 2019 sont aussi consultables.`;
}

function OnlineIntro({
  departments,
  debateCounts,
}: {
  departments: readonly OnlineDepartment[];
  debateCounts: DebateCounts;
}) {
  const summary = onlineSummary(departments) + debateSentence(debateCounts);
  const browsable =
    departments.length > 0 || Object.keys(debateCounts).length > 0;
  return (
    <p className={INTRO_TEXT}>
      {browsable
        ? `${summary} Sélectionnez un département pour lire ses contenus.`
        : summary}
    </p>
  );
}

export function OnlineSectionView({
  departments,
  debateCounts = {},
}: {
  departments: readonly OnlineDepartment[];
  debateCounts?: DebateCounts;
}) {
  return (
    <OnlineLayout
      intro={
        <OnlineIntro departments={departments} debateCounts={debateCounts} />
      }
      map={
        <DepartmentMap departments={departments} debateCounts={debateCounts} />
      }
      areas={<AreaTags departments={departments} />}
    />
  );
}

// Le titre reste dans la coquille statique pendant que la base répond.
export function OnlineSectionFallback() {
  return (
    <OnlineLayout
      intro={
        <p role="status" className={INTRO_TEXT}>
          Chargement des départements en ligne…
        </p>
      }
      map={<div aria-hidden="true" className={MAP_SIZE} />}
    />
  );
}

// `connection` garde la lecture hors du prérendu de `next build`, qui tourne
// sans base : la section arrive à la requête, servie par le cache.
// Base injoignable : seule cette section le dit, le reste de l'accueil
// s'affiche. Le détail de l'erreur reste dans les logs du serveur.
export async function OnlineSection() {
  await connection();
  const [departments, debateCounts] = await Promise.all([
    readOnlineDepartments(),
    readDebateCounts(),
  ]);
  return departments === undefined ? (
    <OnlineSectionUnavailable />
  ) : (
    <OnlineSectionView departments={departments} debateCounts={debateCounts} />
  );
}

// Sans compte du Grand Débat, la carte reste celle des cahiers.
export async function readDebateCounts(): Promise<DebateCounts> {
  try {
    return await countDebateByDepartment();
  } catch (error) {
    console.error("Carte : contributions du Grand Débat illisibles", error);
    return {};
  }
}

async function readOnlineDepartments(): Promise<
  OnlineDepartment[] | undefined
> {
  try {
    return await listOnlineDepartments();
  } catch (error) {
    console.error("Accueil : départements en ligne illisibles", error);
    return undefined;
  }
}

export function OnlineSectionUnavailable() {
  return (
    <OnlineLayout
      intro={
        <p className={INTRO_TEXT}>
          La liste des départements en ligne est momentanément indisponible.
        </p>
      }
      map={<DepartmentMap departments={[]} />}
      areas={<PublicationLink />}
    />
  );
}
