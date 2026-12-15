import type { ResolvedPlace } from "./find-place";
import { pageSearchHref } from "./search-params";

export interface BreadcrumbSegment {
  label: string;
  href: string;
}

export interface SearchBreadcrumb {
  segments: BreadcrumbSegment[];
  current: string;
}

export interface DepartmentCrumb {
  name: string;
  code: string;
}

// « Pontarlier (25) » → « Pontarlier » : le département est déjà le maillon
// précédent. Une ancienne commune garde sa précision entre parenthèses.
const DEPARTMENT_SUFFIX = / \((\d{2}|2[AB]|9\d{2})\)$/;

// Le fil d'Ariane d'une recherche par lieu : Accueil, puis le département
// d'une commune, puis le lieu. Sans lieu : « Rechercher ».
export function searchBreadcrumb(
  place: ResolvedPlace | undefined,
  department: DepartmentCrumb | undefined,
): SearchBreadcrumb {
  if (place === undefined) return { segments: [], current: "Rechercher" };
  if (place.codes.kind === "departments") {
    return { segments: [], current: place.displayName };
  }
  return {
    segments:
      department === undefined
        ? []
        : [
            {
              label: `${department.name} (${department.code})`,
              href: pageSearchHref({ place: department.code }),
            },
          ],
    current: place.displayName.replace(DEPARTMENT_SUFFIX, ""),
  };
}
