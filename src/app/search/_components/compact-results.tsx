import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { fr } from "@codegouvfr/react-dsfr";
import { contributionLabel } from "@/lib/debate-search/labels";
import type { DebateHit } from "@/lib/debate-search/list-contributions";
import { pageImageSrc } from "@/lib/notebook-links";
import {
  countOccurrences,
  keywordExcerpt,
} from "@/lib/page-search/keyword-excerpt";
import { hasMasked } from "@/lib/page-search/masked-text";
import type { ListedPage } from "@/lib/page-search/reader-pages";
import {
  type Crumb,
  contributionCrumbs,
  debateSourceOf,
  pageCrumbs,
} from "@/lib/page-search/result-crumbs";
import {
  type ContributionPlace,
  contributionPlace,
  contributionText,
  pageListTitle,
} from "@/lib/page-search/result-titles";
import {
  type PageSearch,
  pageSearchHref,
} from "@/lib/page-search/search-params";
import { type SearchResult, resultKey } from "@/lib/page-search/search-results";
import { MaskedPassagesDialog } from "./masked-passages-dialog";
import { ResultCrumbs } from "./result-footer";
import { TranscriptionText } from "./transcription-text";

function occurrencesLabel(count: number): string {
  return count > 1 ? `${count} occurrences` : `${count} occurrence`;
}

const BADGES = {
  notebooks: { label: "Cahier citoyen", color: "fr-badge--purple-glycine" },
  contributions: {
    label: "Contribution en ligne",
    color: "fr-badge--brown-opera",
  },
  reports: { label: "Compte rendu", color: "fr-badge--brown-opera" },
} as const;

// Une ligne de la liste compacte : le badge de la source et le titre, lien
// vers le résultat lu seul, l'extrait autour du mot-clé, la source et le
// nombre d'occurrences, puis la vignette d'une page.
function CompactRow({
  source,
  title,
  href,
  text,
  words,
  crumbs,
  current,
  notice,
  thumbnail,
}: {
  source: keyof typeof BADGES;
  title: ReactNode;
  href: string;
  text: string;
  words: ReadonlySet<string>;
  crumbs: readonly Crumb[];
  current: string;
  notice?: ReactNode;
  thumbnail?: ReactNode;
}) {
  const badge = BADGES[source];
  return (
    <li className="flex items-start justify-between gap-6 border-b border-[var(--border-default-grey)] px-0 py-6 md:px-6 md:py-8">
      <div className="flex max-w-[720px] min-w-0 flex-1 flex-col gap-3">
        <h3 className="fr-text--md fr-mb-0 flex flex-wrap items-center gap-2 leading-6">
          <span className={fr.cx("fr-badge", "fr-badge--sm", badge.color)}>
            {badge.label}
          </span>
          <Link
            href={href}
            className="bg-none font-bold text-[var(--text-action-high-blue-france)] hover:underline"
          >
            {title}
          </Link>
        </h3>
        <p className="fr-mb-0 leading-7 [&_mark]:px-0.5">
          <TranscriptionText text={keywordExcerpt(text, words)} words={words} />
        </p>
        <ResultCrumbs crumbs={crumbs} current={current}>
          <span className="ms-0.5 flex items-center gap-1.5 text-[var(--text-mention-grey)]">
            <span aria-hidden="true">·</span>
            {occurrencesLabel(countOccurrences(text, words))}
          </span>
        </ResultCrumbs>
        {notice}
      </div>
      {thumbnail}
    </li>
  );
}

function Thumbnail({ page }: { page: ListedPage }) {
  if (page.onlineVersion === null) return null;
  return (
    <Image
      src={pageImageSrc(page.notebookId, page.number, page.onlineVersion)}
      alt=""
      width={104}
      height={147}
      unoptimized
      className="hidden h-[147px] w-[104px] shrink-0 border border-[var(--border-default-grey)] object-cover md:block"
    />
  );
}

function PageRow({
  page,
  href,
  keyword,
  words,
}: {
  page: ListedPage;
  href: string;
  keyword: string;
  words: ReadonlySet<string>;
}) {
  return (
    <CompactRow
      source="notebooks"
      title={pageListTitle(page)}
      href={href}
      text={page.text}
      words={words}
      crumbs={pageCrumbs(page, keyword)}
      current={`Page ${page.number}`}
      notice={
        <MaskedPassagesDialog
          target={{ notebookId: page.notebookId, page: page.number }}
          masked={hasMasked(page.text)}
          reportHref={href}
        />
      }
      thumbnail={<Thumbnail page={page} />}
    />
  );
}

// « n° 3-2098 · Commune non précisée (25870) » : le numéro et le code postal
// en gras, la mention en clair.
function ContributionTitle({
  hit,
  place,
}: {
  hit: DebateHit;
  place: ContributionPlace;
}) {
  const label = contributionLabel(hit);
  switch (place.kind) {
    case "shared":
      return (
        <>
          {label} · <span className="font-normal">Commune non précisée</span> (
          {place.postalCode})
        </>
      );
    case "named":
      return `${label} · ${place.label}`;
    case "none":
      return label;
  }
}

interface CompactResultsProps {
  results: readonly SearchResult[];
  // Rang dans la liste entière du premier résultat montré, à partir de 1.
  firstRank: number;
  search: PageSearch;
  keyword: string;
  words: ReadonlySet<string>;
  // La commune cherchée, « Palise (25870) » ; absente pour un autre lieu.
  municipality: string | undefined;
  shared: ReadonlySet<string>;
}

// La liste compacte d'une recherche par mot-clé : une ligne par résultat dans
// un seul encadré, chacune menant au résultat lu seul (`?result=<rang>`).
export function CompactResults({
  results,
  firstRank,
  search,
  keyword,
  words,
  municipality,
  shared,
}: CompactResultsProps) {
  return (
    <ul className="fr-raw-list bg-[var(--background-default-grey)] px-4 py-2 shadow-[var(--overlap-shadow)] md:px-8">
      {results.map((result, index) => {
        const href = pageSearchHref({ ...search, result: firstRank + index });
        if (result.kind === "page") {
          return (
            <PageRow
              key={resultKey(result)}
              page={result.page}
              href={href}
              keyword={keyword}
              words={words}
            />
          );
        }
        const { hit } = result;
        return (
          <CompactRow
            key={resultKey(result)}
            source={debateSourceOf(hit)}
            title={
              <ContributionTitle
                hit={hit}
                place={contributionPlace(hit, municipality, shared)}
              />
            }
            href={href}
            text={contributionText(hit)}
            words={words}
            crumbs={contributionCrumbs(hit, search)}
            current={contributionLabel(hit)}
          />
        );
      })}
    </ul>
  );
}
