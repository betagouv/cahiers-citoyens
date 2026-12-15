import Link from "next/link";
import type { ReactNode } from "react";
import { fr } from "@codegouvfr/react-dsfr";
import { Pagination } from "@codegouvfr/react-dsfr/Pagination";
import type { DebateFilters } from "@/lib/debate-search/debate-filters";
import { debateSummary } from "@/lib/debate-search/labels";
import { formatNumber } from "@/lib/format";
import {
  DEBATE_PAGE_SIZE,
  type DebateHit,
  countContributions,
  listContributions,
} from "@/lib/debate-search/list-contributions";
import type { ResolvedPlace } from "@/lib/page-search/find-place";
import { matchingWords } from "@/lib/page-search/matching-words";
import { formatPlaceCodes } from "@/lib/page-search/place-codes";
import {
  type TypedKeyword,
  pageSearchHref,
} from "@/lib/page-search/search-params";
import { BroadSearchNotice } from "./broad-search-notice";
import { DebateContributionCard } from "./debate-contribution-card";

// Contributions montrées sous les cahiers, avant le lien vers toutes.
export const DEBATE_PREVIEW_SIZE = 3;

interface DebateResultsProps {
  place: ResolvedPlace | undefined;
  keyword: string;
  typed: TypedKeyword;
  filters: DebateFilters;
  pageIndex: number;
  // Sous le titre, par exemple un avis sur les cahiers.
  notice?: ReactNode;
  // Sans contribution trouvée, les pistes pour élargir la recherche.
  emptyHelp?: ReactNode;
}

function debateHref(
  place: ResolvedPlace | undefined,
  typed: TypedKeyword,
  filters: DebateFilters,
  page: number,
): string {
  const placeCode = place === undefined ? "" : formatPlaceCodes(place.codes);
  return pageSearchHref({
    ...typed,
    place: placeCode,
    source: "debate",
    ...filters,
    pageIndex: page,
  });
}

function CardList({
  hits,
  words,
}: {
  hits: DebateHit[];
  words: ReadonlySet<string>;
}) {
  return (
    <ol className="fr-raw-list flex flex-col gap-4">
      {hits.map((hit) => (
        <li key={hit.id}>
          <DebateContributionCard hit={hit} words={words} />
        </li>
      ))}
    </ol>
  );
}

// `?source=debate` : les contributions du lieu qui contiennent le mot-clé,
// dix par page de résultats.
export async function DebateResults({
  place,
  keyword,
  typed,
  filters,
  pageIndex,
  notice,
  emptyHelp,
}: DebateResultsProps) {
  const [total, hits, words] = await Promise.all([
    countContributions(place?.codes, keyword, filters),
    listContributions(place?.codes, keyword, pageIndex, filters),
    matchingWords(keyword),
  ]);
  const pageCount = Math.max(1, Math.ceil(total / DEBATE_PAGE_SIZE));
  return (
    <section aria-labelledby="results-title">
      <h1 id="results-title" className={fr.cx("fr-h3")}>
        {debateSummary(total, keyword, place?.displayName, filters)}
      </h1>
      <BroadSearchNotice
        total={total}
        keyword={keyword}
        hasPlace={place !== undefined}
      />
      {notice}
      {total === 0 && emptyHelp}
      {total > 0 && hits.length === 0 && (
        <p>
          Cette page de résultats n’existe pas.{" "}
          <Link href={debateHref(place, typed, filters, 1)}>
            Revenir à la première page
          </Link>
        </p>
      )}
      {hits.length > 0 && (
        <div className="bg-[var(--background-alt-brown-opera)] px-4 pt-4 pb-8 md:px-8">
          {pageCount > 1 && (
            <p className={fr.cx("fr-text--sm")}>
              Page {pageIndex} sur {pageCount}
            </p>
          )}
          <CardList hits={hits} words={words} />
        </div>
      )}
      {pageCount > 1 && hits.length > 0 && (
        <div className="fr-mt-2w flex justify-center">
          <Pagination
            count={pageCount}
            defaultPage={pageIndex}
            showFirstLast
            getPageLinkProps={(page) => ({
              href: debateHref(place, typed, filters, page),
            })}
          />
        </div>
      )}
    </section>
  );
}

// « Toutes les sources » : sous les cahiers, les premières contributions du
// Grand Débat et un lien vers les autres.
export async function DebatePreview({
  place,
  keyword,
  typed,
}: Omit<DebateResultsProps, "filters" | "pageIndex" | "notice" | "emptyHelp">) {
  const [total, hits, words] = await Promise.all([
    countContributions(place?.codes, keyword),
    listContributions(place?.codes, keyword, 1, {
      pageSize: DEBATE_PREVIEW_SIZE,
    }),
    matchingWords(keyword),
  ]);
  return (
    <section aria-labelledby="debate-title" className="fr-mt-6w">
      <h2 id="debate-title" className={fr.cx("fr-h4")}>
        {debateSummary(total, keyword, place?.displayName)}
      </h2>
      {hits.length > 0 && (
        <div className="bg-[var(--background-alt-brown-opera)] px-4 pt-4 pb-8 md:px-8">
          <CardList hits={hits} words={words} />
        </div>
      )}
      {total > hits.length && (
        <p className="fr-mt-3w">
          <Link
            href={debateHref(place, typed, {}, 1)}
            className={fr.cx(
              "fr-link",
              "fr-icon-arrow-right-line",
              "fr-link--icon-right",
            )}
          >
            Voir les {formatNumber(total)} contributions du Grand Débat
          </Link>
        </p>
      )}
    </section>
  );
}
