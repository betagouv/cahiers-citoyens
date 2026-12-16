import Link from "next/link";
import type { ReactNode } from "react";
import { fr } from "@codegouvfr/react-dsfr";
import { Pagination } from "@codegouvfr/react-dsfr/Pagination";
import type { ResolvedPlace } from "@/lib/page-search/find-place";
import {
  type PlaceNotebook,
  listPlaceNotebooks,
  selectedNotebookId,
} from "@/lib/page-search/place-notebooks";
import {
  type PlaceCodes,
  formatPlaceCodes,
} from "@/lib/page-search/place-codes";
import { matchingWords } from "@/lib/page-search/matching-words";
import { findReaderPages } from "@/lib/page-search/reader-pages";
import { resultsSummary } from "@/lib/page-search/results-summary";
import {
  type ReaderDisplay,
  type TypedKeyword,
  pageSearchHref,
} from "@/lib/page-search/search-params";
import type { SearchSource } from "@/lib/page-search/search-source";
import { BroadSearchNotice } from "./broad-search-notice";
import { NotAWord } from "./not-a-word";
import { NotOnlineNotice } from "./not-online-notice";
import { ReaderPageCard } from "./reader-page-card";
import { ReadingNotice } from "./reading-notice";
import { ResultsFilter, ResultsHeader } from "./results-toolbar";

// Pages lues par écran : une, ou dix à la suite.
export const PAGES_PER_SCREEN: Record<ReaderDisplay, number> = {
  single: 1,
  continuous: 10,
};

interface PlaceResultsProps {
  place: ResolvedPlace;
  // Le mot cherché : la saisie, ou sa correction.
  keyword: string;
  // La saisie, que les liens gardent.
  typed: TypedKeyword;
  pageIndex: number;
  notebookId: string;
  display: ReaderDisplay;
  source: SearchSource;
  // Contributions du Grand Débat montrées sous les pages.
  contributionCount?: number;
  // Les pistes pour élargir une recherche sans résultat.
  emptyHelp?: ReactNode;
}

interface ReaderProps {
  codes: PlaceCodes;
  keyword: string;
  pageIndex: number;
  notebooks: readonly PlaceNotebook[];
  notebookId: string;
  display: ReaderDisplay;
  pageHref: (page: number) => string;
}

// Les pages de l'écran `pageIndex`, dans le cahier choisi ou dans tous.
async function Reader({
  codes,
  keyword,
  pageIndex,
  notebooks,
  notebookId,
  display,
  pageHref,
}: ReaderProps) {
  const perScreen = PAGES_PER_SCREEN[display];
  const [pages, words] = await Promise.all([
    findReaderPages(
      { place: codes, keyword, notebookId },
      (pageIndex - 1) * perScreen,
      perScreen,
    ),
    matchingWords(keyword),
  ]);
  if (pages.length === 0) {
    return (
      <p className="fr-mb-0">
        Cette page de résultats n’existe pas.{" "}
        <Link href={pageHref(1)}>Revenir à la première page</Link>
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {pages.map((page) => (
        <ReaderPageCard
          key={`${page.notebookId}-${page.number}`}
          page={page}
          notebookLabel={
            notebooks.find((item) => item.id === page.notebookId)?.label ??
            "Cahier"
          }
          keyword={keyword}
          words={words}
        />
      ))}
    </div>
  );
}

// Les écrans du cahier choisi, ou de tous les cahiers.
function countScreens(
  notebooks: readonly PlaceNotebook[],
  selected: string,
  display: ReaderDisplay,
): number {
  const shown =
    notebooks.find((item) => item.id === selected)?.pageCount ??
    notebooks.reduce((sum, item) => sum + item.pageCount, 0);
  return Math.ceil(shown / PAGES_PER_SCREEN[display]);
}

function ScreenPagination({
  screens,
  pageIndex,
  pageHref,
}: {
  screens: number;
  pageIndex: number;
  pageHref: (page: number) => string;
}) {
  if (screens <= 1) return null;
  return (
    <div className="fr-mt-2w flex justify-center">
      <Pagination
        count={screens}
        defaultPage={Math.min(pageIndex, screens)}
        showFirstLast
        getPageLinkProps={(page) => ({ href: pageHref(page) })}
      />
    </div>
  );
}

interface ReaderSectionProps {
  codes: PlaceCodes;
  keyword: string;
  pageIndex: number;
  notebooks: readonly PlaceNotebook[];
  notebookId: string;
  display: ReaderDisplay;
  source: SearchSource;
  typed: TypedKeyword;
  title: string;
  // Pages et contributions montrées.
  resultCount: number;
}

// Le titre et ses actions, le filtre et l'affichage, les pages lues, puis la
// pagination d'écran en écran dans le cahier choisi ou dans tous.
function ReaderSection({
  codes,
  keyword,
  pageIndex,
  notebooks,
  notebookId,
  display,
  source,
  typed,
  title,
  resultCount,
}: ReaderSectionProps) {
  const selected = selectedNotebookId(notebooks, notebookId);
  const placeCode = formatPlaceCodes(codes);
  const link = { ...typed, place: placeCode, source, display };
  function pageHref(page: number): string {
    return pageSearchHref({ ...link, notebookId: selected, pageIndex: page });
  }
  return (
    <>
      <ResultsHeader
        title={title}
        placeCode={placeCode}
        typed={typed}
        selected={selected}
      />
      <BroadSearchNotice
        total={resultCount}
        keyword={keyword}
        hasPlace
        withDebate={source === "all"}
      />
      <ResultsFilter
        notebooks={notebooks}
        selected={selected}
        placeCode={placeCode}
        typed={typed}
        display={display}
        source={source}
      />
      <div className="bg-[var(--background-alt-brown-opera)] px-4 pt-4 pb-8 md:px-8">
        <ReadingNotice />
        <Reader
          codes={codes}
          keyword={keyword}
          pageIndex={pageIndex}
          notebooks={notebooks}
          notebookId={selected}
          display={display}
          pageHref={pageHref}
        />
      </div>
      <ScreenPagination
        screens={countScreens(notebooks, selected, display)}
        pageIndex={pageIndex}
        pageHref={pageHref}
      />
    </>
  );
}

// Les pages d'une commune ou d'un département, une par écran ou à la suite,
// sous leur titre. Sans aucune page en ligne, avec ou sans mot-clé, l'avis le
// dit ; un mot-clé absent des pages du lieu passe la main à `NotAWord`.
export async function PlaceResults({
  place,
  keyword,
  typed,
  pageIndex,
  notebookId,
  display,
  source,
  contributionCount = 0,
  emptyHelp,
}: PlaceResultsProps) {
  const { codes } = place;
  const notebooks = await listPlaceNotebooks(codes, keyword);
  if (notebooks.length === 0) {
    return (
      <section aria-labelledby="results-title">
        <h1 id="results-title" className={fr.cx("fr-h3", "fr-mb-2w")}>
          {resultsSummary(0, "", place.displayName)}
        </h1>
        <NotOnlineNotice />
        {emptyHelp}
      </section>
    );
  }
  const total = notebooks.reduce((sum, item) => sum + item.pageCount, 0);
  if (total === 0) {
    return (
      <NotAWord
        place={place}
        placeCode={formatPlaceCodes(codes)}
        keyword={keyword}
        typed={typed}
        pageIndex={pageIndex}
        source={source}
        emptyHelp={emptyHelp}
      />
    );
  }
  return (
    <section aria-labelledby="results-title">
      <ReaderSection
        codes={codes}
        keyword={keyword}
        pageIndex={pageIndex}
        notebooks={notebooks}
        notebookId={notebookId}
        display={display}
        source={source}
        typed={typed}
        title={resultsSummary(total, keyword, place.displayName)}
        resultCount={total + contributionCount}
      />
    </section>
  );
}
