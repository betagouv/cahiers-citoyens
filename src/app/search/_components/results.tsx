import { countContributions } from "@/lib/debate-search/list-contributions";
import { countPages } from "@/lib/page-search/count-pages";
import type { ResolvedPlace } from "@/lib/page-search/find-place";
import { formatPlaceCodes } from "@/lib/page-search/place-codes";
import type { SegmentCounts } from "@/lib/page-search/result-window";
import { totalResults } from "@/lib/page-search/result-window";
import type { PageSearch } from "@/lib/page-search/search-params";
import {
  type SearchSource,
  includesNotebooks,
} from "@/lib/page-search/search-source";
import { BroadSearchNotice } from "./broad-search-notice";
import { NoNotebookCallout } from "./no-notebook-callout";
import { NotAWord } from "./not-a-word";
import { NotOnlineNotice } from "./not-online-notice";
import { ResultList } from "./result-list";
import { ResultsHeader, searchHeading } from "./results-header";
import { SourceTags } from "./source-tags";
import { PerPageControl } from "./per-page-control";
import { WiderSearches } from "./wider-searches";

interface ResultsProps {
  place: ResolvedPlace | undefined;
  // La recherche de l'URL, son lieu par ses codes.
  search: PageSearch;
  // Le mot cherché : la saisie de `search`, ou sa correction.
  keyword: string;
}

// Les résultats de chaque part, toutes sources : les tags les annoncent.
async function countSegments(
  place: ResolvedPlace | undefined,
  keyword: string,
): Promise<SegmentCounts> {
  const codes = place?.codes;
  const [notebooks, contributions, reports] = await Promise.all([
    countPages(codes, keyword),
    countContributions(codes, keyword, "contributions"),
    countContributions(codes, keyword, "reports"),
  ]);
  return { notebooks, contributions, reports };
}

// Les parts que montre la source choisie ; les autres comptent 0.
function inSource(counts: SegmentCounts, source: SearchSource): SegmentCounts {
  return {
    notebooks: includesNotebooks(source) ? counts.notebooks : 0,
    contributions:
      source === "all" || source === "contributions" ? counts.contributions : 0,
    reports: source === "all" || source === "reports" ? counts.reports : 0,
  };
}

// Un mot-clé qu'aucune page d'un lieu qui en a ne contient : `NotAWord` dit
// s'il est un mot des cahiers et propose les mots proches.
function isMissingWord(
  place: ResolvedPlace | undefined,
  keyword: string,
  source: SearchSource,
): place is ResolvedPlace {
  return (
    keyword !== "" &&
    includesNotebooks(source) &&
    place !== undefined &&
    place.pageCount > 0
  );
}

// Le lieu n'a encore aucune page en ligne : l'encart d'une commune, l'avis
// d'un département.
function NotOnline({ place }: { place: ResolvedPlace }) {
  if (place.codes.kind === "municipality") {
    return (
      <NoNotebookCallout
        municipality={place.displayName.replace(/ \([^)]*\)$/, "")}
      />
    );
  }
  return <NotOnlineNotice />;
}

// Les résultats d'une recherche : le titre et ses actions, les tags des
// sources et le nombre par page, puis la liste. Un mot-clé absent des pages
// d'un lieu qui en a passe la main à `NotAWord`.
export async function Results({ place, search, keyword }: ResultsProps) {
  const all = await countSegments(place, keyword);
  const counts = inSource(all, search.source);
  const total = totalResults(counts);
  const typed = { keyword: search.keyword, exact: search.exact };
  const placeCode = place === undefined ? "" : formatPlaceCodes(place.codes);
  if (total === 0 && isMissingWord(place, keyword, search.source)) {
    return (
      <NotAWord
        place={place}
        placeCode={placeCode}
        keyword={keyword}
        typed={typed}
        pageIndex={search.pageIndex}
        source={search.source}
        emptyHelp={<WiderSearches search={search} place={place} />}
      />
    );
  }
  const notOnline =
    place !== undefined &&
    place.pageCount === 0 &&
    includesNotebooks(search.source) ? (
      <NotOnline place={place} />
    ) : undefined;
  return (
    <section aria-labelledby="results-title">
      <ResultsHeader
        title={searchHeading(place?.displayName, keyword)}
        placeCode={placeCode}
        typed={typed}
      />
      <BroadSearchNotice
        total={total}
        keyword={keyword}
        hasPlace={place !== undefined}
      />
      <div className="fr-mt-3w fr-mb-2w flex flex-wrap items-center justify-between gap-4">
        <SourceTags search={search} counts={all} />
        <PerPageControl search={search} />
      </div>
      {total === 0 ? (
        <>
          {notOnline}
          <WiderSearches search={search} place={place} />
        </>
      ) : (
        <ResultList
          place={place?.codes}
          search={search}
          keyword={keyword}
          counts={counts}
          notice={notOnline}
        />
      )}
    </section>
  );
}
