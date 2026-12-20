import {
  type DebateHit,
  listContributions,
} from "@/lib/debate-search/list-contributions";
import {
  type SharedPostalCode,
  findSharedPostalCodes,
} from "@/lib/debate-search/shared-postal-codes";
import type { PlaceCodes } from "./place-codes";
import { type ListedPage, findReaderPages } from "./reader-pages";
import {
  type SegmentCounts,
  type SegmentSlice,
  resultWindow,
} from "./result-window";

// Un résultat de la liste : une page des cahiers, ou une contribution en
// ligne ou un compte rendu du Grand Débat.
export type SearchResult =
  { kind: "page"; page: ListedPage } | { kind: "contribution"; hit: DebateHit };

async function fetchSlice(
  place: PlaceCodes | undefined,
  keyword: string,
  { segment, offset, limit }: SegmentSlice,
): Promise<SearchResult[]> {
  if (segment === "notebooks") {
    const pages = await findReaderPages({ place, keyword }, offset, limit);
    return pages.map((page) => ({ kind: "page", page }));
  }
  const hits = await listContributions(place, keyword, {
    source: segment,
    offset,
    limit,
  });
  return hits.map((hit) => ({ kind: "contribution", hit }));
}

// Les résultats de l'écran `pageIndex`, `perPage` par écran, dans l'ordre de
// la liste : les tranches de chaque part (`resultWindow`) à la suite.
export async function fetchResults(
  place: PlaceCodes | undefined,
  keyword: string,
  counts: SegmentCounts,
  pageIndex: number,
  perPage: number,
): Promise<SearchResult[]> {
  const slices = resultWindow(counts, pageIndex, perPage);
  const results = await Promise.all(
    slices.map((slice) => fetchSlice(place, keyword, slice)),
  );
  return results.flat();
}

export function resultKey(result: SearchResult): string {
  return result.kind === "page"
    ? `page-${result.page.notebookId}-${result.page.number}`
    : `contribution-${result.hit.id}`;
}

// Les codes postaux des contributions montrées qui ne disent pas de quelle
// commune elles viennent. Seulement pour une commune cherchée : dans un
// département, le code postal suffit.
export function sharedPostalCodes(
  place: PlaceCodes | undefined,
  results: readonly SearchResult[],
): Promise<SharedPostalCode[]> {
  if (place?.kind !== "municipality") return Promise.resolve([]);
  const codes = new Set(
    results.flatMap((result) =>
      result.kind === "contribution" && result.hit.postalCode !== null
        ? [result.hit.postalCode]
        : [],
    ),
  );
  return findSharedPostalCodes([...codes]);
}
