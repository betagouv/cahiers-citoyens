import { formatNumber } from "@/lib/format";
import type { ResultCounts } from "./responses";
import type { SearchSource } from "./search-source";

// Ce que le bouton du formulaire sait des résultats qu'il va montrer.
export type PageCountState =
  | { status: "unknown" }
  | { status: "loading" }
  | ({ status: "known" } & ResultCounts);

const LOADING_LABELS: Record<SearchSource, string> = {
  all: "Voir les résultats",
  notebooks: "Voir les pages",
  contributions: "Voir les contributions",
  reports: "Voir les comptes rendus",
};

// Chaque part des résultats, au singulier et au pluriel.
const PARTS = [
  { key: "pageCount", one: "la page", many: "pages" },
  { key: "contributionCount", one: "la contribution", many: "contributions" },
  { key: "reportCount", one: "le compte rendu", many: "comptes rendus" },
] as const;

function countLabel(count: number, one: string, many: string): string {
  return count === 1
    ? `Voir ${one}`
    : `Voir les ${formatNumber(count)} ${many}`;
}

function knownLabel(counts: ResultCounts): string {
  const [only, ...others] = PARTS.filter(({ key }) => counts[key] > 0);
  if (only === undefined) return "Rechercher";
  if (others.length === 0)
    return countLabel(counts[only.key], only.one, only.many);
  return countLabel(
    counts.pageCount + counts.contributionCount + counts.reportCount,
    "le résultat",
    "résultats",
  );
}

// « Rechercher » tant qu'aucun nombre n'est connu ou qu'il est nul, puis le
// nombre de la seule part trouvée (« Voir les 286 pages », « Voir les 12
// contributions », « Voir le compte rendu ») ou, plusieurs à la fois, « Voir
// les 298 résultats ». Pendant le calcul, un libellé de même forme garde la
// largeur du bouton à peu près stable.
export function submitLabel(
  state: PageCountState,
  source: SearchSource = "notebooks",
): string {
  switch (state.status) {
    case "unknown":
      return "Rechercher";
    case "loading":
      return LOADING_LABELS[source];
    case "known":
      return knownLabel(state);
  }
}
