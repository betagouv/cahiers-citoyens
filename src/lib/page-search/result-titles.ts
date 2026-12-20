import type { DebateHit } from "@/lib/debate-search/list-contributions";
import { contributionLabel } from "@/lib/debate-search/labels";
import type { ResolvedPlace } from "./find-place";
import type { ListedPage } from "./reader-pages";
import { debateSourceOf, pagePlaceLabel } from "./result-crumbs";

// Où situer une contribution dans son titre : son code postal, partagé par
// plusieurs communes (« Commune non précisée (25870) ») ou non, ou rien.
export type ContributionPlace =
  | { kind: "shared"; postalCode: string }
  | { kind: "named"; label: string }
  | { kind: "none" };

// La commune cherchée, « Palise (25870) » ; rien pour un autre lieu.
export function searchedMunicipality(
  place: ResolvedPlace | undefined,
): string | undefined {
  return place?.codes.kind === "municipality" ? place.displayName : undefined;
}

// Une contribution d'une commune cherchée (`municipality`, « Palise
// (25870) ») porte le nom de la commune, sauf quand son code postal en désigne
// plusieurs ; ailleurs, son code postal.
export function contributionPlace(
  hit: DebateHit,
  municipality: string | undefined,
  shared: ReadonlySet<string>,
): ContributionPlace {
  const { postalCode } = hit;
  if (postalCode === null) return { kind: "none" };
  if (shared.has(postalCode)) return { kind: "shared", postalCode };
  if (municipality !== undefined) return { kind: "named", label: municipality };
  return { kind: "named", label: `Code postal ${postalCode}` };
}

export function contributionPlaceText(place: ContributionPlace): string {
  switch (place.kind) {
    case "shared":
      return `Commune non précisée (${place.postalCode})`;
    case "named":
      return place.label;
    case "none":
      return "";
  }
}

const SOURCE_TITLES = {
  contributions: "Contribution en ligne",
  reports: "Compte rendu",
} as const;

function joinTitle(parts: readonly string[]): string {
  return parts.filter((part) => part !== "").join(" · ");
}

// « Page 3 · Palise (25870) » : le titre d'une page dans la liste compacte.
export function pageListTitle(page: ListedPage): string {
  return joinTitle([`Page ${page.number}`, pagePlaceLabel(page) ?? ""]);
}

// « Palise (25870) · Cahier citoyen 1 · Page 3 » : le titre d'une page lue
// seule.
export function pageDetailTitle(page: ListedPage): string {
  return joinTitle([
    pagePlaceLabel(page) ?? "",
    `Cahier citoyen ${page.notebookRank}`,
    `Page ${page.number}`,
  ]);
}

// « Code postal 25870 · Contribution en ligne · n° 3-2098 » : le titre d'une
// contribution ou d'un compte rendu lus seuls.
export function contributionDetailTitle(
  hit: DebateHit,
  place: ContributionPlace,
): string {
  return joinTitle([
    contributionPlaceText(place),
    SOURCE_TITLES[debateSourceOf(hit)],
    contributionLabel(hit),
  ]);
}

// Le texte d'une contribution où chercher le mot-clé : ses réponses ouvertes.
export function contributionText(hit: DebateHit): string {
  return hit.answers
    .flatMap(({ text }) => (text === null ? [] : [text]))
    .join("\n");
}
