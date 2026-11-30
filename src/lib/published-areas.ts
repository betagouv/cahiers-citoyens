import { type OnlineDepartment, isOverseasDepartment } from "./departments";

// Une étiquette de la page d'accueil : un département de métropole, ou
// « Outre-mer », qui regroupe les départements d'outre-mer en ligne.
export interface PublishedArea {
  name: string;
  label: string;
  codes: readonly string[];
  notebookCount: number;
  lastPublishedMonth: string;
}

const OVERSEAS_NAME = "Outre-mer";

function overseasArea([first, ...others]: readonly OnlineDepartment[]):
  PublishedArea | undefined {
  if (first === undefined) return undefined;
  const overseas = [first, ...others];
  return {
    name: OVERSEAS_NAME,
    label: OVERSEAS_NAME,
    codes: overseas.map((department) => department.code).toSorted(),
    notebookCount: overseas.reduce(
      (sum, department) => sum + department.notebookCount,
      0,
    ),
    lastPublishedMonth: others.reduce(
      (latest, department) =>
        department.lastPublishedMonth > latest
          ? department.lastPublishedMonth
          : latest,
      first.lastPublishedMonth,
    ),
  };
}

// Les zones en ligne, dans l'ordre alphabétique de leur nom.
export function publishedAreas(
  departments: readonly OnlineDepartment[],
): PublishedArea[] {
  const areas: PublishedArea[] = departments
    .filter((department) => !isOverseasDepartment(department.code))
    .map((department) => ({
      name: department.name,
      label: `${department.name} (${department.code})`,
      codes: [department.code],
      notebookCount: department.notebookCount,
      lastPublishedMonth: department.lastPublishedMonth,
    }));
  const overseas = overseasArea(
    departments.filter((department) => isOverseasDepartment(department.code)),
  );
  if (overseas !== undefined) areas.push(overseas);
  return areas.toSorted((a, b) => a.name.localeCompare(b.name, "fr"));
}

// Les zones mises en ligne le mois de la dernière publication.
export function latestAreas(
  areas: readonly PublishedArea[],
): { month: string; areas: PublishedArea[] } | undefined {
  const month = areas
    .map((area) => area.lastPublishedMonth)
    .toSorted()
    .at(-1);
  if (month === undefined) return undefined;
  return {
    month,
    areas: areas.filter((area) => area.lastPublishedMonth === month),
  };
}

export function areaHref(area: Pick<PublishedArea, "codes">): string {
  return `/search?place=${area.codes.join(",")}`;
}

// Où mène le clic sur un département de la carte : la recherche de sa zone.
export function areaHrefByCode(
  areas: readonly PublishedArea[],
): ReadonlyMap<string, string> {
  return new Map(
    areas.flatMap((area) => area.codes.map((code) => [code, areaHref(area)])),
  );
}
