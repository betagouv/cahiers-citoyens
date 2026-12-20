import { countResults } from "./count-results";
import type { PlaceCodes } from "./place-codes";
import type { SegmentCounts } from "./result-window";
import { type SearchSource, includesPart } from "./search-source";

// Les résultats de chaque part, toutes sources : les tags les annoncent.
export async function countSegments(
  place: PlaceCodes | undefined,
  keyword: string,
): Promise<SegmentCounts> {
  const { pageCount, contributionCount, reportCount } = await countResults({
    source: "all",
    place,
    keyword,
  });
  return {
    notebooks: pageCount,
    contributions: contributionCount,
    reports: reportCount,
  };
}

// Les parts que montre la source choisie ; les autres comptent 0.
export function inSource(
  counts: SegmentCounts,
  source: SearchSource,
): SegmentCounts {
  return {
    notebooks: includesPart(source, "notebooks") ? counts.notebooks : 0,
    contributions: includesPart(source, "contributions")
      ? counts.contributions
      : 0,
    reports: includesPart(source, "reports") ? counts.reports : 0,
  };
}
