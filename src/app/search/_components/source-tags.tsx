import Link from "next/link";
import { fr } from "@codegouvfr/react-dsfr";
import { formatNumber } from "@/lib/format";
import {
  type SegmentCounts,
  totalResults,
} from "@/lib/page-search/result-window";
import {
  type PageSearch,
  pageSearchHref,
} from "@/lib/page-search/search-params";
import {
  SEARCH_SOURCES,
  SEARCH_SOURCE_LABELS,
  type SearchSource,
} from "@/lib/page-search/search-source";

function sourceCount(source: SearchSource, counts: SegmentCounts): string {
  switch (source) {
    case "all":
      return formatNumber(totalResults(counts));
    case "notebooks":
      return counts.notebooks > 1
        ? `${formatNumber(counts.notebooks)} pages`
        : `${counts.notebooks} page`;
    case "contributions":
    case "reports":
      return formatNumber(counts[source]);
  }
}

function sourceTotal(source: SearchSource, counts: SegmentCounts): number {
  return source === "all" ? totalResults(counts) : counts[source];
}

// Les sources en tags DSFR, chacune avec son nombre de résultats : des liens,
// pour filtrer sans JavaScript. La source affichée porte `aria-current`, que
// `globals.css` dessine comme un tag sélectionné, même sans résultat ; une
// autre source vide est un bouton désactivé.
export function SourceTags({
  search,
  counts,
}: {
  search: PageSearch;
  counts: SegmentCounts;
}) {
  return (
    <nav aria-label="Filtrer par source">
      <ul className="fr-raw-list source-filter flex flex-wrap gap-3">
        {SEARCH_SOURCES.map((source) => {
          const label = `${SEARCH_SOURCE_LABELS[source]} · ${sourceCount(source, counts)}`;
          const current = source === search.source;
          const empty = sourceTotal(source, counts) === 0;
          return (
            <li key={source}>
              {empty && !current ? (
                <button type="button" className={fr.cx("fr-tag")} disabled>
                  {label}
                </button>
              ) : (
                <Link
                  href={pageSearchHref({ ...search, source, pageIndex: 1 })}
                  className={fr.cx("fr-tag")}
                  aria-current={current ? "true" : undefined}
                >
                  {label}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
