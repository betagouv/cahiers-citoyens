import type { DebateHit } from "@/lib/debate-search/list-contributions";
import { notebookHref } from "@/lib/notebook-links";
import type { ListedPage } from "./reader-pages";
import { type PageSearch, hasCriteria, pageSearchHref } from "./search-params";
import {
  type DebateSource,
  SEARCH_SOURCE_LABELS,
  type SearchSource,
} from "./search-source";

export interface Crumb {
  label: string;
  // Absent : un maillon qui ne mène nulle part.
  href?: string;
}

function departmentCrumb(
  name: string | null,
  code: string | null,
  source: SearchSource,
): Crumb[] {
  if (code === null) return [];
  return [
    {
      label: `${name ?? "Département"} (${code})`,
      href: pageSearchHref({ place: code, source }),
    },
  ];
}

// « Cahier 1 de Palise » : le cahier d'une page, pour son titre et son
// signalement.
export function pageNotebookLabel(page: ListedPage): string {
  return page.municipalityName === null
    ? `Cahier ${page.notebookRank}`
    : `Cahier ${page.notebookRank} de ${page.municipalityName}`;
}

// La commune d'une page, « Palise (25870) » ; vide pour une page sans commune.
export function pagePlaceLabel(page: ListedPage): string | null {
  const { municipalityName } = page;
  if (municipalityName === null) return null;
  const code = page.postalCode ?? page.departmentCode;
  return code === null ? municipalityName : `${municipalityName} (${code})`;
}

// D'où vient une page : « Doubs (25) › Palise (25870) › Cahier citoyen (1) »,
// la page suivant en dernier maillon. Le cahier mène à la page dans le cahier,
// mot-clé surligné.
export function pageCrumbs(page: ListedPage, keyword: string): Crumb[] {
  const label = pagePlaceLabel(page);
  const municipality: Crumb[] =
    label === null || page.inseeCode === null
      ? []
      : [{ label, href: pageSearchHref({ place: page.inseeCode }) }];
  return [
    ...departmentCrumb(page.departmentName, page.departmentCode, "notebooks"),
    ...municipality,
    {
      label: `Cahier citoyen (${page.notebookRank})`,
      href: notebookHref(page.notebookId, page.number, keyword),
    },
  ];
}

export function debateSourceOf(hit: DebateHit): DebateSource {
  return hit.formKind === "local_meeting_report" ? "reports" : "contributions";
}

// D'où vient une contribution : « Doubs (25) › Code postal 25870 ›
// Contributions en ligne », la contribution suivant en dernier maillon. La
// source mène aux contributions de même source de la recherche affichée, lieu
// et mot-clé saisis ; sans l'un ni l'autre, elle ne mène nulle part.
export function contributionCrumbs(
  hit: DebateHit,
  search: Pick<PageSearch, "place" | "keyword" | "exact">,
): Crumb[] {
  const source = debateSourceOf(hit);
  const label = SEARCH_SOURCE_LABELS[source];
  return [
    ...departmentCrumb(hit.departmentName, hit.departmentCode, source),
    ...(hit.postalCode === null
      ? []
      : [{ label: `Code postal ${hit.postalCode}` }]),
    hasCriteria(search)
      ? {
          label,
          href: pageSearchHref({
            place: search.place,
            keyword: search.keyword,
            exact: search.exact,
            source,
          }),
        }
      : { label },
  ];
}
