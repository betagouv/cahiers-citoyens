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
import { findReaderPage } from "@/lib/page-search/reader-pages";
import { resultsSummary } from "@/lib/page-search/results-summary";
import { pageSearchHref } from "@/lib/page-search/search-params";
import { NoPages } from "./no-pages";
import { NotAWord } from "./not-a-word";
import { ReaderPageCard } from "./reader-page-card";
import { ResultsToolbar } from "./results-toolbar";

type Municipality = Extract<PlaceCodes, { kind: "municipality" }>;

interface MunicipalityResultsProps {
  place: ResolvedPlace;
  codes: Municipality;
  keyword: string;
  pageIndex: number;
  notebookId: string;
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
  pageHref: (page: number) => string;
}

// La page de rang `pageIndex` dans le cahier choisi, ou dans tous.
async function Reader({
  codes,
  keyword,
  pageIndex,
  notebooks,
  notebookId,
  pageHref,
}: ReaderProps) {
  const page = await findReaderPage(
    { place: codes, keyword, notebookId },
    pageIndex,
  );
  if (page === undefined) {
    return (
      <p className="fr-mb-0">
        Cette page de résultats n’existe pas.{" "}
        <Link href={pageHref(1)}>Revenir à la première page</Link>
      </p>
    );
  }
  const notebook = notebooks.find((item) => item.id === page.notebookId);
  return (
    <ReaderPageCard
      page={page}
      notebookLabel={notebook?.label ?? "Cahier"}
      keyword={keyword}
    />
  );
}

interface ReaderSectionProps {
  codes: Municipality;
  keyword: string;
  pageIndex: number;
  notebooks: readonly MunicipalityNotebook[];
  notebookId: string;
  title: string;
}

// Le filtre et les actions, la page lue, puis la pagination de page en page
// dans le cahier choisi ou dans tous.
function ReaderSection({
  codes,
  keyword,
  pageIndex,
  notebooks,
  notebookId,
  title,
}: ReaderSectionProps) {
  const selected = selectedNotebookId(notebooks, notebookId);
  const shown =
    notebooks.find((item) => item.id === selected)?.pageCount ??
    notebooks.reduce((sum, item) => sum + item.pageCount, 0);
  function pageHref(page: number): string {
    return pageSearchHref(codes.code, keyword, page, selected);
  }
  return (
    <>
      <ResultsToolbar
        notebooks={notebooks}
        selected={selected}
        placeCode={codes.code}
        keyword={keyword}
        title={title}
      />
      <div className="bg-[var(--background-alt-brown-opera)] px-4 pt-4 pb-8 md:px-8">
        <ReadingNotice />
        <Reader
          codes={codes}
          keyword={keyword}
          pageIndex={pageIndex}
          notebooks={notebooks}
          notebookId={selected}
          pageHref={pageHref}
        />
      </div>
      {shown > 1 && (
        <div className="fr-mt-2w flex justify-center">
          <Pagination
            count={shown}
            defaultPage={Math.min(pageIndex, shown)}
            showFirstLast
            getPageLinkProps={(page) => ({ href: pageHref(page) })}
          />
        </div>
      )}
    </>
  );
}

// Les pages d'une commune, une par écran, sous leur titre. Un mot-clé absent
// de la commune passe la main à `NotAWord`.
export async function MunicipalityResults({
  place,
  codes,
  keyword,
  pageIndex,
  notebookId,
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
      <h1 id="results-title" className={fr.cx("fr-h3", "fr-mb-2w")}>
        {title}
      </h1>
      {total === 0 ? (
        <NoPages />
      ) : (
        <ReaderSection
          codes={codes}
          keyword={keyword}
          pageIndex={pageIndex}
          notebooks={notebooks}
          notebookId={notebookId}
          title={title}
        />
      )}
    </section>
  );
}
