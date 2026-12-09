import Link from "next/link";
import { fr } from "@codegouvfr/react-dsfr";
import { Pagination } from "@codegouvfr/react-dsfr/Pagination";
import type { ResolvedPlace } from "@/lib/page-search/find-place";
import {
  type MunicipalityNotebook,
  listMunicipalityNotebooks,
  selectedNotebookId,
} from "@/lib/page-search/municipality-notebooks";
import type { PlaceCodes } from "@/lib/page-search/place-codes";
import { findReaderPages } from "@/lib/page-search/reader-pages";
import { resultsSummary } from "@/lib/page-search/results-summary";
import {
  type ReaderDisplay,
  pageSearchHref,
} from "@/lib/page-search/search-params";
import { NoPages } from "./no-pages";
import { NotAWord } from "./not-a-word";
import { ReaderPageCard } from "./reader-page-card";
import { ResultsFilter, ResultsHeader } from "./results-toolbar";

type Municipality = Extract<PlaceCodes, { kind: "municipality" }>;

// Pages lues par écran : une, ou dix à la suite.
export const PAGES_PER_SCREEN: Record<ReaderDisplay, number> = {
  single: 1,
  continuous: 10,
};

interface MunicipalityResultsProps {
  place: ResolvedPlace;
  codes: Municipality;
  keyword: string;
  pageIndex: number;
  notebookId: string;
  display: ReaderDisplay;
}

function ReadingNotice() {
  return (
    <p className="fr-text--sm fr-mb-2w flex items-start gap-2">
      <span
        aria-hidden="true"
        className={`${fr.cx("fr-icon-information-line", "fr-icon--sm")} flex h-6 shrink-0 items-center`}
      />
      <span>
        Vous lisez la transcription des pages manuscrites.{" "}
        <Link
          href="/understanding"
          className="text-[var(--text-action-high-blue-france)]"
        >
          Comprendre les cahiers
        </Link>
      </span>
    </p>
  );
}

interface ReaderProps {
  codes: Municipality;
  keyword: string;
  pageIndex: number;
  notebooks: readonly MunicipalityNotebook[];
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
  const pages = await findReaderPages(
    { place: codes, keyword, notebookId },
    (pageIndex - 1) * perScreen,
    perScreen,
  );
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
        />
      ))}
    </div>
  );
}

interface ReaderSectionProps {
  codes: Municipality;
  keyword: string;
  pageIndex: number;
  notebooks: readonly MunicipalityNotebook[];
  notebookId: string;
  display: ReaderDisplay;
  title: string;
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
  title,
}: ReaderSectionProps) {
  const selected = selectedNotebookId(notebooks, notebookId);
  const shown =
    notebooks.find((item) => item.id === selected)?.pageCount ??
    notebooks.reduce((sum, item) => sum + item.pageCount, 0);
  const screens = Math.ceil(shown / PAGES_PER_SCREEN[display]);
  function pageHref(page: number): string {
    return pageSearchHref(codes.code, keyword, page, selected, display);
  }
  return (
    <>
      <ResultsHeader
        title={title}
        placeCode={codes.code}
        keyword={keyword}
        selected={selected}
      />
      <ResultsFilter
        notebooks={notebooks}
        selected={selected}
        placeCode={codes.code}
        keyword={keyword}
        display={display}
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
      {screens > 1 && (
        <div className="fr-mt-2w flex justify-center">
          <Pagination
            count={screens}
            defaultPage={Math.min(pageIndex, screens)}
            showFirstLast
            getPageLinkProps={(page) => ({ href: pageHref(page) })}
          />
        </div>
      )}
    </>
  );
}

// Les pages d'une commune, une par écran ou à la suite, sous leur titre. Un
// mot-clé absent de la commune passe la main à `NotAWord`.
export async function MunicipalityResults({
  place,
  codes,
  keyword,
  pageIndex,
  notebookId,
  display,
}: MunicipalityResultsProps) {
  const notebooks = await listMunicipalityNotebooks(codes, keyword);
  const total = notebooks.reduce((sum, item) => sum + item.pageCount, 0);
  if (total === 0 && keyword !== "") {
    return (
      <NotAWord
        place={place}
        placeCode={codes.code}
        keyword={keyword}
        pageIndex={pageIndex}
      />
    );
  }
  const title = resultsSummary(total, keyword, place.displayName);
  return (
    <section aria-labelledby="results-title">
      {total === 0 ? (
        <>
          <h1 id="results-title" className={fr.cx("fr-h3", "fr-mb-2w")}>
            {title}
          </h1>
          <NoPages />
        </>
      ) : (
        <ReaderSection
          codes={codes}
          keyword={keyword}
          pageIndex={pageIndex}
          notebooks={notebooks}
          notebookId={notebookId}
          display={display}
          title={title}
        />
      )}
    </section>
  );
}
