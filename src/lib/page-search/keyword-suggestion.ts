import { formatNumber } from "@/lib/format";
import type { ResultCounts } from "./responses";
import { type SearchSource, includesPart } from "./search-source";
import { type WordSuggestion, pageCountLabel } from "./word-suggestion";

// Une proposition du champ « Mot-clé » : le mot, et le nombre de pages, de
// contributions en ligne et de comptes rendus du lieu qui le contiennent (0
// hors de la source cherchée).
export interface KeywordSuggestion extends WordSuggestion, ResultCounts {}

function countLabel(count: number, one: string, many: string): string {
  return `${formatNumber(count)} ${count > 1 ? many : one}`;
}

// Les comptes d'un mot ou d'un lieu, un par part qui le contient :
// « 7 pages », « 340 contributions », « 1 compte rendu ».
export function keywordCountLabels(counts: ResultCounts): string[] {
  const labels = [
    counts.pageCount > 0 ? pageCountLabel(counts.pageCount) : "",
    counts.contributionCount > 0
      ? countLabel(counts.contributionCount, "contribution", "contributions")
      : "",
    counts.reportCount > 0
      ? countLabel(counts.reportCount, "compte rendu", "comptes rendus")
      : "",
  ];
  return labels.filter((label) => label !== "");
}

// Les comptes d'un lieu dans la source cherchée : les autres parts comptent 0.
export function countsInSource(
  counts: ResultCounts,
  source: SearchSource,
): ResultCounts {
  return {
    pageCount: includesPart(source, "notebooks") ? counts.pageCount : 0,
    contributionCount: includesPart(source, "contributions")
      ? counts.contributionCount
      : 0,
    reportCount: includesPart(source, "reports") ? counts.reportCount : 0,
  };
}

// Ce que les suggestions reprennent, pour les textes d'aide.
export const SOURCE_CORPUS: Record<SearchSource, string> = {
  all: "les cahiers publiés et les contributions du Grand Débat",
  notebooks: "les cahiers publiés",
  contributions: "les contributions en ligne du Grand Débat",
  reports: "les comptes rendus de réunions locales du Grand Débat",
};

export const NO_WORD_TEXT: Record<SearchSource, string> = {
  all: "Aucun mot des cahiers publiés ni des contributions du Grand Débat ne commence ainsi.",
  notebooks: "Aucun mot des cahiers publiés ne commence ainsi.",
  contributions:
    "Aucun mot des contributions en ligne du Grand Débat ne commence ainsi.",
  reports:
    "Aucun mot des comptes rendus de réunions locales ne commence ainsi.",
};
