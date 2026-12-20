// Les trois parts de la liste de résultats, dans l'ordre où elle les montre.
export const RESULT_SEGMENTS = [
  "notebooks",
  "contributions",
  "reports",
] as const;
export type ResultSegment = (typeof RESULT_SEGMENTS)[number];

export type SegmentCounts = Record<ResultSegment, number>;

// Ce qu'une part fournit à un écran : `limit` résultats à partir du rang
// `offset` (à partir de 0) de cette part.
export interface SegmentSlice {
  segment: ResultSegment;
  offset: number;
  limit: number;
}

// Les tranches de l'écran `pageIndex` (à partir de 1), `perPage` résultats par
// écran, quand les parts se suivent : pages des cahiers, contributions en
// ligne, puis comptes rendus. Une part absente de l'écran n'y figure pas ;
// au-delà du dernier écran, aucune tranche.
export function resultWindow(
  counts: SegmentCounts,
  pageIndex: number,
  perPage: number,
): SegmentSlice[] {
  const slices: SegmentSlice[] = [];
  let start = (pageIndex - 1) * perPage;
  let remaining = perPage;
  for (const segment of RESULT_SEGMENTS) {
    const count = counts[segment];
    if (remaining > 0 && start < count) {
      const limit = Math.min(remaining, count - start);
      slices.push({ segment, offset: start, limit });
      remaining -= limit;
    }
    start = Math.max(0, start - count);
  }
  return slices;
}

export function totalResults(counts: SegmentCounts): number {
  return RESULT_SEGMENTS.reduce((sum, segment) => sum + counts[segment], 0);
}
