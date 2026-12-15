import type { ReactNode } from "react";
import { fr } from "@codegouvfr/react-dsfr";
import type { ResolvedPlace } from "@/lib/page-search/find-place";
import {
  isSingleWord,
  parseKeywordQuery,
} from "@/lib/page-search/keyword-query";
import { listPages } from "@/lib/page-search/list-pages";
import {
  notAWordTitle,
  placePagesTitle,
  resultsSummary,
} from "@/lib/page-search/results-summary";
import {
  type TypedKeyword,
  pageSearchHref,
} from "@/lib/page-search/search-params";
import type { SearchSource } from "@/lib/page-search/search-source";
import { suggestWords } from "@/lib/page-search/suggest-words";
import { HitList } from "./hit-list";
import { WordAlternatives } from "./word-alternatives";

interface NotAWordProps {
  place: ResolvedPlace | undefined;
  placeCode: string;
  keyword: string;
  typed: TypedKeyword;
  pageIndex: number;
  source: SearchSource;
  // Les pistes pour élargir la recherche.
  emptyHelp?: ReactNode;
}

// Le mot-clé n'est dans aucune page, souvent un début de mot (« retr »). Le
// bouton du formulaire annonçait alors les pages du lieu : on les montre,
// sous un avis qui propose les mots entiers qui commencent ainsi, puis les
// recherches plus larges. Plusieurs mots ou une expression ne sont pas « un
// mot » : le titre dit alors qu'aucune page ne les contient.
export async function NotAWord({
  place,
  placeCode,
  keyword,
  typed,
  pageIndex,
  source,
  emptyHelp,
}: NotAWordProps) {
  const placeHasPages = place !== undefined && place.pageCount > 0;
  const [suggestions, hits] = await Promise.all([
    suggestWords(keyword, place?.codes),
    placeHasPages ? listPages(place.codes, "", pageIndex) : [],
  ]);
  const isWordStart =
    (placeHasPages || suggestions.length > 0) &&
    isSingleWord(parseKeywordQuery(keyword));
  return (
    <>
      <section aria-labelledby="word-notice-title">
        <h1 id="word-notice-title" className={fr.cx("fr-h3")}>
          {isWordStart
            ? notAWordTitle(keyword, place?.displayName)
            : resultsSummary(0, keyword, place?.displayName)}
        </h1>
        <WordAlternatives
          suggestions={suggestions}
          placeCode={placeCode}
          keyword={keyword}
          source={source}
        />
        {emptyHelp}
      </section>
      {placeHasPages && (
        <section aria-labelledby="results-title" className="fr-mt-6w">
          <h2 id="results-title" className={fr.cx("fr-h4")}>
            {placePagesTitle(place.pageCount, place.displayName)}
          </h2>
          <HitList
            hits={hits}
            total={place.pageCount}
            pageIndex={pageIndex}
            keywordOf={() => ""}
            pageHref={(page) =>
              pageSearchHref({
                ...typed,
                place: placeCode,
                source,
                pageIndex: page,
              })
            }
          />
        </section>
      )}
    </>
  );
}
