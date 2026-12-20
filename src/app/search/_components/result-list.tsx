import Link from "next/link";
import type { ReactNode } from "react";
import { Pagination } from "@codegouvfr/react-dsfr/Pagination";
import {
  type DebateHit,
  listContributions,
} from "@/lib/debate-search/list-contributions";
import {
  type SharedPostalCode,
  findSharedPostalCodes,
} from "@/lib/debate-search/shared-postal-codes";
import { formatNumber } from "@/lib/format";
import type { PlaceCodes } from "@/lib/page-search/place-codes";
import { matchingWords } from "@/lib/page-search/matching-words";
import {
  type ListedPage,
  findReaderPages,
} from "@/lib/page-search/reader-pages";
import {
  contributionCrumbs,
  pageCrumbs,
  pageNotebookLabel,
} from "@/lib/page-search/result-crumbs";
import {
  type SegmentCounts,
  type SegmentSlice,
  resultWindow,
  totalResults,
} from "@/lib/page-search/result-window";
import {
  type PageSearch,
  pageSearchHref,
} from "@/lib/page-search/search-params";
import { DebateContributionCard } from "./debate-contribution-card";
import { InfoLine, WhyButton } from "./info-line";
import { RESULTS_ORDER_MODAL_ID, postalCodeModalId } from "./modal-ids";
import { PostalCodeDialog } from "./postal-code-dialog";
import { ReaderPageCard } from "./reader-page-card";
import { ResultsOrderDialog } from "./results-order-dialog";

type Result =
  { kind: "page"; page: ListedPage } | { kind: "contribution"; hit: DebateHit };

async function fetchSlice(
  place: PlaceCodes | undefined,
  keyword: string,
  { segment, offset, limit }: SegmentSlice,
): Promise<Result[]> {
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

// Les codes postaux des contributions montrées qui ne disent pas de quelle
// commune elles viennent. Seulement pour une commune cherchée : dans un
// département, le code postal suffit.
function sharedPostalCodes(
  place: PlaceCodes | undefined,
  results: readonly Result[],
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
  result: Result;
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
      crumbs={contributionCrumbs(hit, search.place)}
      notice={
        hit.postalCode !== null &&
        shared.has(hit.postalCode) && (
          <PostalCodeNotice postalCode={hit.postalCode} />
        )
      }
    />
  );
}

function resultKey(result: Result): string {
  return result.kind === "page"
    ? `page-${result.page.notebookId}-${result.page.number}`
    : `contribution-${result.hit.id}`;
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
  // La recherche de l'URL, son lieu par ses codes.
  search: PageSearch;
  // Le mot cherché : la saisie, ou sa correction.
  keyword: string;
  // Les résultats de chaque part dans la source choisie.
  counts: SegmentCounts;
  // Au-dessus des cartes, par exemple l'encart d'une commune sans cahier.
  notice?: ReactNode;
}

// La liste des résultats, toutes sources à la suite : les pages des cahiers,
// les contributions en ligne, puis les comptes rendus, `perPage` par écran,
// avec la pagination DSFR en bas.
export async function ResultList({
  place,
  search,
  keyword,
  counts,
  notice,
}: ResultListProps) {
  const total = totalResults(counts);
  const screens = Math.max(1, Math.ceil(total / search.perPage));
  const slices = resultWindow(counts, search.pageIndex, search.perPage);
  const [results, words] = await Promise.all([
    Promise.all(slices.map((slice) => fetchSlice(place, keyword, slice))),
    matchingWords(keyword),
  ]);
  const shown = results.flat();
  const shared = await sharedPostalCodes(place, shown);
  const sharedCodes = new Set(shared.map(({ postalCode }) => postalCode));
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
      {shown.map((result) => (
        <ResultCard
          key={resultKey(result)}
          result={result}
          search={search}
          keyword={keyword}
          words={words}
          shared={sharedCodes}
        />
      ))}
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
