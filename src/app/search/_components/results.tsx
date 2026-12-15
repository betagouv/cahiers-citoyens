import type { DebateFilters } from "@/lib/debate-search/debate-filters";
import { countResults } from "@/lib/page-search/count-results";
import type { ResolvedPlace } from "@/lib/page-search/find-place";
import type { PageSearch } from "@/lib/page-search/search-params";
import { DebatePreview, DebateResults } from "./debate-results";
import { NotOnlineNotice } from "./not-online-notice";
import { PageResults } from "./page-results";
import { PlaceResults } from "./place-results";
import { WiderSearches } from "./wider-searches";

interface ResultsProps {
  place: ResolvedPlace | undefined;
  // La recherche de l'URL, son lieu par ses codes.
  search: PageSearch;
  // Le mot cherché : la saisie de `search`, ou sa correction.
  keyword: string;
}

// Sous le titre des contributions, quand aucune page ne contient le mot : le
// lieu n'a pas de cahier en ligne, ou ses cahiers n'ont pas ce mot.
function NotebooksNotice({
  place,
  keyword,
}: Pick<ResultsProps, "place" | "keyword">) {
  if (place?.pageCount === 0) return <NotOnlineNotice />;
  const where = place === undefined ? "" : ` de ${place.displayName}`;
  return (
    <p>
      Aucune page des cahiers publiés{where} ne contient « {keyword} ».
    </p>
  );
}

// Les cahiers, puis, avec « Toutes les sources », un aperçu des contributions.
function NotebookResults({
  place,
  search,
  keyword,
  contributionCount,
}: ResultsProps & { contributionCount: number }) {
  const typed = { keyword: search.keyword, exact: search.exact };
  // Un lieu seul sans cahier montre ses contributions : rien à élargir.
  const emptyHelp =
    search.source === "all" && keyword === "" ? undefined : (
      <WiderSearches search={search} place={place} />
    );
  const shared = { keyword, typed, contributionCount, emptyHelp };
  return (
    <>
      {place === undefined ? (
        <PageResults
          {...shared}
          pageIndex={search.pageIndex}
          source={search.source}
        />
      ) : (
        <PlaceResults
          {...shared}
          place={place}
          pageIndex={search.pageIndex}
          notebookId={search.notebookId}
          display={search.display}
          source={search.source}
        />
      )}
      {search.source === "all" && (
        <DebatePreview place={place} keyword={keyword} typed={typed} />
      )}
    </>
  );
}

// Les résultats d'une recherche, dans la source choisie. Avec « Toutes les
// sources », un mot présent dans les seules contributions les met en tête,
// plutôt que l'avis « n'est pas un mot des cahiers ».
export async function Results({ place, search, keyword }: ResultsProps) {
  const counts =
    search.source === "all" && keyword !== ""
      ? await countResults({ source: "all", place: place?.codes, keyword })
      : undefined;
  const debateFirst =
    counts !== undefined &&
    counts.pageCount === 0 &&
    counts.contributionCount > 0;
  if (search.source !== "debate" && !debateFirst) {
    return (
      <NotebookResults
        place={place}
        search={search}
        keyword={keyword}
        contributionCount={counts?.contributionCount ?? 0}
      />
    );
  }
  const filters: DebateFilters = debateFirst
    ? {}
    : { theme: search.theme, format: search.format };
  return (
    <DebateResults
      place={place}
      keyword={keyword}
      typed={{ keyword: search.keyword, exact: search.exact }}
      filters={filters}
      pageIndex={search.pageIndex}
      notice={
        debateFirst && <NotebooksNotice place={place} keyword={keyword} />
      }
      emptyHelp={<WiderSearches search={search} place={place} />}
    />
  );
}
