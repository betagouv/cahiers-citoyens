import Link from "next/link";
import type { ReactNode } from "react";
import { Pagination } from "@codegouvfr/react-dsfr/Pagination";
import { formatNumber } from "@/lib/format";
import type { PlaceCodes } from "@/lib/page-search/place-codes";
import { matchingWords } from "@/lib/page-search/matching-words";
import {
  contributionCrumbs,
  pageCrumbs,
  pageNotebookLabel,
} from "@/lib/page-search/result-crumbs";
import {
  type SegmentCounts,
  totalResults,
} from "@/lib/page-search/result-window";
import {
  type PageSearch,
  pageSearchHref,
} from "@/lib/page-search/search-params";
import {
  type SearchResult,
  fetchResults,
  resultKey,
  sharedPostalCodes,
} from "@/lib/page-search/search-results";
import { CompactResults } from "./compact-results";
import { DebateContributionCard } from "./debate-contribution-card";
import { InfoLine, WhyButton } from "./info-line";
import { RESULTS_ORDER_MODAL_ID, postalCodeModalId } from "./modal-ids";
import { PostalCodeDialog } from "./postal-code-dialog";
import { ReaderPageCard } from "./reader-page-card";
import { ResultsOrderDialog } from "./results-order-dialog";

function PostalCodeNotice({ postalCode }: { postalCode: string }) {
  return (
    <InfoLine>
      Commune non précisée.{" "}
      <WhyButton modalId={postalCodeModalId(postalCode)} />
    </InfoLine>
  );
}

function ResultCard({
  result,
  search,
  keyword,
  words,
  shared,
}: {
  result: SearchResult;
  search: PageSearch;
  keyword: string;
  words: ReadonlySet<string>;
  shared: ReadonlySet<string>;
}) {
  if (result.kind === "page") {
    const { page } = result;
    return (
      <ReaderPageCard
        page={page}
        notebookLabel={pageNotebookLabel(page)}
        crumbs={pageCrumbs(page, keyword)}
        words={words}
      />
    );
  }
  const { hit } = result;
  return (
    <DebateContributionCard
      hit={hit}
      words={words}
      crumbs={contributionCrumbs(hit, search)}
      notice={
        hit.postalCode !== null &&
        shared.has(hit.postalCode) && (
          <PostalCodeNotice postalCode={hit.postalCode} />
        )
      }
    />
  );
}

function CountLine({ total }: { total: number }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
      <h2 className="fr-h6 fr-mb-0 text-[var(--text-label-brown-opera)]">
        {total === 1 ? "1 résultat" : `${formatNumber(total)} résultats`}
      </h2>
      <InfoLine>
        Ordre d’affichage des résultats.{" "}
        <WhyButton modalId={RESULTS_ORDER_MODAL_ID}>En savoir plus</WhyButton>
      </InfoLine>
    </div>
  );
}

interface ResultListProps {
  place: PlaceCodes | undefined;
  // La commune cherchée, « Palise (25870) » ; absente pour un autre lieu.
  municipality?: string;
  // La recherche de l'URL, son lieu par ses codes.
  search: PageSearch;
  // Le mot cherché : la saisie, ou sa correction.
  keyword: string;
  // Les résultats de chaque part dans la source choisie.
  counts: SegmentCounts;
  // Au-dessus des cartes, par exemple l'encart d'une commune sans cahier.
  notice?: ReactNode;
}

// Les résultats de l'écran : avec un mot-clé, la liste compacte, chaque
// ligne menant au résultat lu seul ; sans, les cartes entières.
function ShownResults({
  results,
  municipality,
  search,
  keyword,
  words,
  shared,
}: {
  results: readonly SearchResult[];
  municipality: string | undefined;
  search: PageSearch;
  keyword: string;
  words: ReadonlySet<string>;
  shared: ReadonlySet<string>;
}) {
  if (results.length === 0) return null;
  if (keyword !== "") {
    return (
      <CompactResults
        results={results}
        firstRank={(search.pageIndex - 1) * search.perPage + 1}
        search={search}
        keyword={keyword}
        words={words}
        municipality={municipality}
        shared={shared}
      />
    );
  }
  return results.map((result) => (
    <ResultCard
      key={resultKey(result)}
      result={result}
      search={search}
      keyword={keyword}
      words={words}
      shared={shared}
    />
  ));
}

// La liste des résultats, toutes sources à la suite : les pages des cahiers,
// les contributions en ligne, puis les comptes rendus, `perPage` par écran,
// avec la pagination DSFR en bas.
export async function ResultList({
  place,
  municipality,
  search,
  keyword,
  counts,
  notice,
}: ResultListProps) {
  const total = totalResults(counts);
  const screens = Math.max(1, Math.ceil(total / search.perPage));
  const [shown, words] = await Promise.all([
    fetchResults(place, keyword, counts, search.pageIndex, search.perPage),
    matchingWords(keyword),
  ]);
  const shared = await sharedPostalCodes(place, shown);
  function pageHref(page: number): string {
    return pageSearchHref({ ...search, pageIndex: page });
  }
  return (
    <div className="flex flex-col gap-6 bg-[var(--background-alt-brown-opera)] px-4 pt-6 pb-8 md:px-14">
      <CountLine total={total} />
      {notice}
      {shown.length === 0 && total > 0 && (
        <p className="fr-mb-0">
          Cette page de résultats n’existe pas.{" "}
          <Link href={pageHref(1)}>Revenir à la première page</Link>
        </p>
      )}
      <ShownResults
        results={shown}
        municipality={municipality}
        search={search}
        keyword={keyword}
        words={words}
        shared={new Set(shared.map(({ postalCode }) => postalCode))}
      />
      {screens > 1 && shown.length > 0 && (
        <div className="fr-mt-2w flex justify-center">
          <Pagination
            count={screens}
            defaultPage={search.pageIndex}
            showFirstLast
            getPageLinkProps={(page) => ({ href: pageHref(page) })}
          />
        </div>
      )}
      <ResultsOrderDialog />
      {shared.map((item) => (
        <PostalCodeDialog key={item.postalCode} shared={item} />
      ))}
    </div>
  );
}
