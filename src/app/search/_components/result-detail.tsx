import Link from "next/link";
import type { ReactNode } from "react";
import { fr } from "@codegouvfr/react-dsfr";
import type { ResolvedPlace } from "@/lib/page-search/find-place";
import { countOccurrences } from "@/lib/page-search/keyword-excerpt";
import { matchingWords } from "@/lib/page-search/matching-words";
import { formatPlaceCodes } from "@/lib/page-search/place-codes";
import {
  contributionCrumbs,
  debateSourceOf,
  pageCrumbs,
  pageNotebookLabel,
} from "@/lib/page-search/result-crumbs";
import {
  contributionDetailTitle,
  contributionPlace,
  contributionText,
  pageDetailTitle,
  searchedMunicipality,
} from "@/lib/page-search/result-titles";
import { totalResults } from "@/lib/page-search/result-window";
import {
  type PageSearch,
  pageSearchHref,
} from "@/lib/page-search/search-params";
import {
  type SearchResult,
  fetchResults,
  sharedPostalCodes,
} from "@/lib/page-search/search-results";
import { countSegments, inSource } from "@/lib/page-search/segment-counts";
import { DebateContributionCard } from "./debate-contribution-card";
import { InfoLine, WhyButton } from "./info-line";
import { postalCodeModalId } from "./modal-ids";
import { PostalCodeDialog } from "./postal-code-dialog";
import { ReaderPageCard } from "./reader-page-card";
import { ResultsHeader } from "./results-header";

const WHERE = {
  notebooks: "sur cette page",
  contributions: "dans cette contribution",
  reports: "dans ce compte rendu",
} as const;

function occurrencesLabel(count: number): string {
  return count > 1 ? `${count} occurrences` : `${count} occurrence`;
}

const NAV_BUTTON = fr.cx("fr-btn", "fr-btn--tertiary", "fr-btn--icon-left");

// « Résultat précédent » ou « Résultat suivant » : un lien, ou un bouton
// désactivé au bout de la liste.
function StepLink({ href, next }: { href: string | undefined; next: boolean }) {
  const label = next ? "Résultat suivant" : "Résultat précédent";
  const className = next
    ? fr.cx(
        "fr-btn",
        "fr-btn--tertiary",
        "fr-btn--icon-right",
        "fr-icon-arrow-right-s-line",
      )
    : `${NAV_BUTTON} ${fr.cx("fr-icon-arrow-left-s-line")}`;
  if (href === undefined) {
    return (
      <button type="button" className={className} disabled>
        {label}
      </button>
    );
  }
  return (
    <Link href={href} className={className} rel={next ? "next" : "prev"}>
      {label}
    </Link>
  );
}

function ResultNavigation({
  search,
  rank,
  total,
}: {
  search: PageSearch;
  rank: number;
  total: number;
}) {
  function href(target: number): string | undefined {
    return target < 1 || target > total
      ? undefined
      : pageSearchHref({ ...search, result: target });
  }
  return (
    <nav
      aria-label="Résultat précédent et suivant"
      className="flex flex-wrap items-center justify-between gap-4"
    >
      <StepLink href={href(rank - 1)} next={false} />
      <p className="fr-text--sm fr-mb-0">
        Résultat <strong>{rank}</strong> sur {total}
      </p>
      <StepLink href={href(rank + 1)} next />
    </nav>
  );
}

interface Shown {
  title: string;
  where: string;
  occurrences: number;
  card: ReactNode;
  dialogs?: ReactNode;
}

// Ce que montre la page d'un résultat : son titre, ses occurrences et sa
// carte entière, la même que dans la liste sans mot-clé.
async function describe(
  result: SearchResult,
  place: ResolvedPlace | undefined,
  search: PageSearch,
  keyword: string,
  words: ReadonlySet<string>,
): Promise<Shown> {
  if (result.kind === "page") {
    const { page } = result;
    return {
      title: pageDetailTitle(page),
      where: WHERE.notebooks,
      occurrences: countOccurrences(page.text, words),
      card: (
        <ReaderPageCard
          page={page}
          notebookLabel={pageNotebookLabel(page)}
          crumbs={pageCrumbs(page, keyword)}
          words={words}
        />
      ),
    };
  }
  const { hit } = result;
  const [shared] = await sharedPostalCodes(place?.codes, [result]);
  const municipality = searchedMunicipality(place);
  const codes = new Set(shared === undefined ? [] : [shared.postalCode]);
  return {
    title: contributionDetailTitle(
      hit,
      contributionPlace(hit, municipality, codes),
    ),
    where: WHERE[debateSourceOf(hit)],
    occurrences: countOccurrences(contributionText(hit), words),
    card: (
      <DebateContributionCard
        hit={hit}
        words={words}
        crumbs={contributionCrumbs(hit, search)}
        notice={
          shared !== undefined && (
            <InfoLine>
              Commune non précisée.{" "}
              <WhyButton modalId={postalCodeModalId(shared.postalCode)} />
            </InfoLine>
          )
        }
      />
    ),
    dialogs: shared !== undefined && <PostalCodeDialog shared={shared} />,
  };
}

function Missing({ search }: { search: PageSearch }) {
  return (
    <>
      <h1 id="results-title" className={fr.cx("fr-h3")}>
        Ce résultat n’existe pas
      </h1>
      <p className="fr-mb-0">
        <Link
          href={pageSearchHref({ ...search, result: undefined, pageIndex: 1 })}
        >
          Revenir aux résultats
        </Link>
      </p>
    </>
  );
}

// « Retour aux résultats » vers l'écran de la liste qui montre le résultat,
// le titre et ses actions, puis le nombre de fois où le mot-clé y apparaît.
function DetailHeader({
  search,
  rank,
  keyword,
  shown,
  exportedPlace,
}: {
  search: PageSearch;
  rank: number;
  keyword: string;
  shown: Shown;
  exportedPlace: string;
}) {
  const back = pageSearchHref({
    ...search,
    result: undefined,
    pageIndex: Math.ceil(rank / search.perPage),
  });
  return (
    <>
      <div className="fr-mb-1w flex">
        <Link
          href={back}
          className={fr.cx(
            "fr-btn",
            "fr-btn--sm",
            "fr-btn--tertiary-no-outline",
            "fr-btn--icon-left",
            "fr-icon-arrow-left-s-line",
          )}
        >
          Retour aux résultats
        </Link>
      </div>
      <ResultsHeader
        title={shown.title}
        exportedPlace={exportedPlace}
        typed={{ keyword: search.keyword, exact: search.exact }}
      />
      {keyword !== "" && (
        <p className="fr-mt-1w fr-mb-0">
          {`${occurrencesLabel(shown.occurrences)} de « `}
          <strong>{keyword}</strong>
          {` » ${shown.where}`}
        </p>
      )}
    </>
  );
}

// Un résultat lu seul (`?result=<rang>`) : « Retour aux résultats », son titre
// et ses actions, le nombre de fois où le mot-clé y apparaît, sa carte
// entière, puis les résultats précédent et suivant.
export async function ResultDetail({
  place,
  search,
  keyword,
  rank,
}: {
  place: ResolvedPlace | undefined;
  search: PageSearch;
  keyword: string;
  rank: number;
}) {
  const counts = inSource(
    await countSegments(place?.codes, keyword),
    search.source,
  );
  const total = totalResults(counts);
  const [[result], words] = await Promise.all([
    fetchResults(place?.codes, keyword, counts, rank, 1),
    matchingWords(keyword),
  ]);
  if (result === undefined) return <Missing search={search} />;
  const shown = await describe(result, place, search, keyword, words);
  return (
    <section aria-labelledby="results-title">
      <DetailHeader
        search={search}
        rank={rank}
        keyword={keyword}
        shown={shown}
        exportedPlace={
          counts.notebooks > 0 && place !== undefined
            ? formatPlaceCodes(place.codes)
            : ""
        }
      />
      <div className="fr-mt-3w flex flex-col gap-6 bg-[var(--background-alt-brown-opera)] px-4 py-8 md:px-14">
        {shown.card}
        <ResultNavigation search={search} rank={rank} total={total} />
      </div>
      {shown.dialogs}
    </section>
  );
}
