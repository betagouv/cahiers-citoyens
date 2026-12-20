import { formatNumber } from "@/lib/format";
import type { SearchSource } from "./search-source";
import { type WordSuggestion, pageCountLabel } from "./word-suggestion";

// Une proposition du champ « Mot-clé » : le mot, le nombre de pages et le
// nombre de contributions du Grand Débat du lieu qui le contiennent (0 hors
// de la source cherchée).
export interface KeywordSuggestion extends WordSuggestion {
  contributionCount: number;
}

export function contributionCountLabel(count: number): string {
  return `${formatNumber(count)} ${count > 1 ? "contributions" : "contribution"}`;
}

// Les comptes d'un mot ou d'un lieu, un par source qui le contient :
// « 7 pages », « 340 contributions ».
export function keywordCountLabels(
  suggestion: Pick<KeywordSuggestion, "pageCount" | "contributionCount">,
): string[] {
  const labels = [
    suggestion.pageCount > 0 ? pageCountLabel(suggestion.pageCount) : "",
    suggestion.contributionCount > 0
      ? contributionCountLabel(suggestion.contributionCount)
      : "",
  ];
  return labels.filter((label) => label !== "");
}

// Les comptes d'un lieu dans la source cherchée : l'autre source compte 0.
export function countsInSource(
  counts: Pick<KeywordSuggestion, "pageCount" | "contributionCount">,
  source: SearchSource,
): Pick<KeywordSuggestion, "pageCount" | "contributionCount"> {
  return {
    pageCount:
      source === "all" || source === "notebooks" ? counts.pageCount : 0,
    contributionCount: source === "notebooks" ? 0 : counts.contributionCount,
  };
}

// Ce que les suggestions reprennent, pour les textes d'aide.
export const SOURCE_CORPUS: Record<SearchSource, string> = {
  all: "les cahiers publiés et les contributions du Grand Débat",
  notebooks: "les cahiers publiés",
  contributions: "les contributions du Grand Débat",
  reports: "les contributions du Grand Débat",
};

export const NO_WORD_TEXT: Record<SearchSource, string> = {
  all: "Aucun mot des cahiers publiés ni des contributions du Grand Débat ne commence ainsi.",
  notebooks: "Aucun mot des cahiers publiés ne commence ainsi.",
  contributions:
    "Aucun mot des contributions du Grand Débat ne commence ainsi.",
  reports: "Aucun mot des contributions du Grand Débat ne commence ainsi.",
};
