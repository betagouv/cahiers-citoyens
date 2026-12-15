import { fr } from "@codegouvfr/react-dsfr";
import { countPages } from "@/lib/page-search/count-pages";
import type { ResolvedPlace } from "@/lib/page-search/find-place";
import { listPages } from "@/lib/page-search/list-pages";
import { formatPlaceCodes } from "@/lib/page-search/place-codes";
import { resultsSummary } from "@/lib/page-search/results-summary";
import {
  type TypedKeyword,
  pageSearchHref,
} from "@/lib/page-search/search-params";
import type { SearchSource } from "@/lib/page-search/search-source";
import { HitList } from "./hit-list";
import { NoPages } from "./no-pages";
import { NotAWord } from "./not-a-word";

interface PageResultsProps {
  place: ResolvedPlace | undefined;
  keyword: string;
  typed: TypedKeyword;
  pageIndex: number;
  source: SearchSource;
}

// Les pages publiées du lieu qui contiennent le mot-clé, 20 par page de
// résultats. Le total et la liste partagent leur filtre (`publishedIn`) et
// partent en parallèle. Un mot-clé sans page passe la main à `NotAWord`.
export async function PageResults({
  place,
  keyword,
  typed,
  pageIndex,
  source,
}: PageResultsProps) {
  const [total, hits] = await Promise.all([
    countPages(place?.codes, keyword),
    listPages(place?.codes, keyword, pageIndex),
  ]);
  const placeCode = place === undefined ? "" : formatPlaceCodes(place.codes);
  if (total === 0 && keyword !== "") {
    return (
      <NotAWord
        place={place}
        placeCode={placeCode}
        keyword={keyword}
        typed={typed}
        pageIndex={pageIndex}
      />
    );
  }
  return (
    <section aria-labelledby="results-title">
      <h1 id="results-title" className={fr.cx("fr-h3")}>
        {resultsSummary(total, keyword, place?.displayName)}
      </h1>
      {total === 0 ? (
        <NoPages />
      ) : (
        <HitList
          hits={hits}
          total={total}
          pageIndex={pageIndex}
          keywordOf={() => keyword}
          pageHref={(page) =>
            pageSearchHref({
              ...typed,
              place: placeCode,
              source,
              pageIndex: page,
            })
          }
        />
      )}
    </section>
  );
}
