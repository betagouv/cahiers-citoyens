import { type OnlineDepartment, isOverseasDepartment } from "./departments";

// Une étiquette de la page d'accueil : un département de métropole, ou
// « Outre-mer », qui regroupe les départements d'outre-mer en ligne.
export interface PublishedArea {
  name: string;
  label: string;
  codes: readonly string[];
  notebookCount: number;
}

const OVERSEAS_NAME = "Outre-mer";

function overseasArea(
  overseas: readonly OnlineDepartment[],
): PublishedArea | undefined {
  if (overseas.length === 0) return undefined;
  return {
    name: OVERSEAS_NAME,
    label: OVERSEAS_NAME,
    codes: overseas.map((department) => department.code).toSorted(),
    notebookCount: overseas.reduce(
      (sum, department) => sum + department.notebookCount,
      0,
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
    }));
  const overseas = overseasArea(
    departments.filter((department) => isOverseasDepartment(department.code)),
  );
  if (overseas !== undefined) areas.push(overseas);
  return areas.toSorted((a, b) => a.name.localeCompare(b.name, "fr"));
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
