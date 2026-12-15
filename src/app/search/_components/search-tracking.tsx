import { Suspense } from "react";
import { countShownResults } from "@/lib/audience/count-shown-results";
import { safeKeyword } from "@/lib/audience/safe-keyword";
import { type SearchReport, usedFilters } from "@/lib/audience/search-report";
import { configuredMatomo } from "@/lib/matomo";
import type { PlaceResolution } from "@/lib/page-search/find-place";
import {
  type PageSearch,
  hasCriteria,
  pageSearchHref,
} from "@/lib/page-search/search-params";
import { TrackSearch } from "./track-search";

interface SearchTrackingProps {
  resolution: PlaceResolution;
  // La recherche de l'URL, son lieu par ses codes.
  search: PageSearch;
  // Le mot cherché : la saisie de `search`, ou sa correction.
  keyword: string;
}

async function describeSearch({
  resolution,
  search,
  keyword,
}: SearchTrackingProps): Promise<SearchReport> {
  const place = resolution.status === "found" ? resolution.place : undefined;
  const { exact, source, theme, format } = search;
  const key = pageSearchHref({
    place: search.place,
    keyword: search.keyword,
    exact,
    source,
    theme,
    format,
  });
  const filters = usedFilters(search, place?.codes);
  if (resolution.status === "unknown") {
    return { kind: "unknown-place", key, hasResults: false, filters };
  }
  const resultCount = await countShownResults(place, search, keyword);
  if (keyword === "") {
    return { kind: "browse", key, hasResults: resultCount > 0, filters };
  }
  return {
    kind: "keyword",
    key,
    keyword: await safeKeyword(keyword),
    source,
    resultCount,
    filters,
  };
}

async function Report(props: SearchTrackingProps) {
  let report: SearchReport;
  try {
    report = await describeSearch(props);
  } catch (error) {
    console.error("Recherche : mesure d'audience en échec", error);
    return null;
  }
  return <TrackSearch report={report} />;
}

// La mesure d'audience d'une recherche par lieu et mot-clé, à part des
// résultats : elle ne les retarde pas et son échec ne les touche pas. Sans
// Matomo configuré, ni requête ni rien dans la page.
export function SearchTracking(props: SearchTrackingProps) {
  const searched =
    props.resolution.status === "unknown" || hasCriteria(props.search);
  if (!searched || configuredMatomo() === undefined) return null;
  return (
    <Suspense fallback={null}>
      <Report {...props} />
    </Suspense>
  );
}
