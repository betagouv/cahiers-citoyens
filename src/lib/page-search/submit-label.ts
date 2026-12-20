import { formatNumber } from "@/lib/format";
import type { SearchSource } from "./search-source";

// Ce que le bouton du formulaire sait des résultats qu'il va montrer.
export type PageCountState =
  | { status: "unknown" }
  | { status: "loading" }
  | { status: "known"; pageCount: number; contributionCount: number };

const LOADING_LABELS: Record<SearchSource, string> = {
  all: "Voir les résultats",
  notebooks: "Voir les pages",
  contributions: "Voir les contributions",
  reports: "Voir les comptes rendus",
};

function countLabel(count: number, one: string, many: string): string {
  return count === 1
    ? `Voir ${one}`
    : `Voir les ${formatNumber(count)} ${many}`;
}

// « Rechercher » tant qu'aucun nombre n'est connu ou qu'il est nul, puis
// « Voir les 286 pages », « Voir les 12 contributions » ou, les deux à la
// fois, « Voir les 298 résultats ». Pendant le calcul, un libellé de même
// forme garde la largeur du bouton à peu près stable.
export function submitLabel(
  state: PageCountState,
  source: SearchSource = "notebooks",
): string {
  switch (state.status) {
    case "unknown":
      return "Rechercher";
    case "loading":
      return LOADING_LABELS[source];
    case "known": {
      const { pageCount, contributionCount } = state;
      if (pageCount === 0 && contributionCount === 0) return "Rechercher";
      if (contributionCount === 0)
        return countLabel(pageCount, "la page", "pages");
      if (pageCount === 0)
        return countLabel(
          contributionCount,
          "la contribution",
          "contributions",
        );
      return countLabel(
        pageCount + contributionCount,
        "le résultat",
        "résultats",
      );
    }
  }
}
