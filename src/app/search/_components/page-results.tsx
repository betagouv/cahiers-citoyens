import type { ReactNode } from "react";
import { fr } from "@codegouvfr/react-dsfr";
import { countPages } from "@/lib/page-search/count-pages";
import { listPages } from "@/lib/page-search/list-pages";
import { resultsSummary } from "@/lib/page-search/results-summary";
import {
  type TypedKeyword,
  pageSearchHref,
} from "@/lib/page-search/search-params";
import type { SearchSource } from "@/lib/page-search/search-source";
import { BroadSearchNotice } from "./broad-search-notice";
import { HitList } from "./hit-list";
import { NotAWord } from "./not-a-word";

interface PageResultsProps {
  keyword: string;
  typed: TypedKeyword;
  pageIndex: number;
  source: SearchSource;
  // Contributions du Grand Débat montrées sous les pages.
  contributionCount?: number;
  emptyHelp?: ReactNode;
}

// Sans lieu, les pages publiées qui contiennent le mot-clé, 20 par page de
// résultats. Le total et la liste partagent leur filtre (`publishedIn`) et
// partent en parallèle. Un mot-clé sans page passe la main à `NotAWord`.
export async function PageResults({
  keyword,
  typed,
  pageIndex,
  source,
  contributionCount = 0,
  emptyHelp,
}: PageResultsProps) {
  const [total, hits] = await Promise.all([
    countPages(undefined, keyword),
    listPages(undefined, keyword, pageIndex),
  ]);
  if (total === 0) {
    return (
      <NotAWord
        place={undefined}
        placeCode=""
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
      <h1 id="results-title" className={fr.cx("fr-h3")}>
        {resultsSummary(total, keyword, undefined)}
      </h1>
      <BroadSearchNotice
        total={total + contributionCount}
        keyword={keyword}
        hasPlace={false}
        withDebate={contributionCount > 0}
      />
      <HitList
        hits={hits}
        total={total}
        pageIndex={pageIndex}
        keywordOf={() => keyword}
        pageHref={(page) =>
          pageSearchHref({ ...typed, place: "", source, pageIndex: page })
        }
      />
    </section>
  );
}
