import Link from "next/link";
import { Suspense } from "react";
import { countResults } from "@/lib/page-search/count-results";
import type { ResolvedPlace } from "@/lib/page-search/find-place";
import { keywordCountLabels } from "@/lib/page-search/keyword-suggestion";
import { parsePlaceCodes } from "@/lib/page-search/place-codes";
import {
  type PageSearch,
  pageSearchHref,
} from "@/lib/page-search/search-params";
import { searchedKeyword } from "@/lib/page-search/searched-keyword";
import { includesNotebooks } from "@/lib/page-search/search-source";
import {
  type WiderSearch,
  widerSearches,
} from "@/lib/page-search/wider-searches";

interface WiderSearchesProps {
  // La recherche sans résultat, son lieu par ses codes.
  search: PageSearch;
  place: ResolvedPlace | undefined;
}

const FOUND_LIST = new Intl.ListFormat("fr", { type: "conjunction" });

interface CountedSearch extends WiderSearch {
  // « 7 pages, 40 contributions et 1 compte rendu » ; vide : aucun résultat ; `undefined` : le
  // compte a échoué, la piste reste proposée.
  found: string | undefined;
}

async function countWiderSearch(wider: WiderSearch): Promise<CountedSearch> {
  const { keyword, exact, place, ...search } = wider.search;
  try {
    const counts = await countResults({
      ...search,
      place: parsePlaceCodes(place),
      keyword: await searchedKeyword(keyword, exact),
    });
    return { ...wider, found: FOUND_LIST.format(keywordCountLabels(counts)) };
  } catch (error) {
    console.error("Recherche : compte d'une piste en échec", error);
    return { ...wider, found: undefined };
  }
}

// Le lieu n'a aucun cahier en ligne et l'avis au-dessus le dit : ce n'est pas
// la recherche qui ne trouve rien.
function isNotOnline({ search, place }: WiderSearchesProps): boolean {
  return includesNotebooks(search.source) && place?.pageCount === 0;
}

async function Suggestions(props: WiderSearchesProps) {
  const { search, place } = props;
  // Quand le mot n'est pas dans les pages du lieu, elles sont déjà dessous.
  const placePagesShown =
    includesNotebooks(search.source) &&
    place !== undefined &&
    place.pageCount > 0;
  const counted = await Promise.all(
    widerSearches(search, place?.label ?? "", placePagesShown).map(
      countWiderSearch,
    ),
  );
  const useful = counted.filter(({ found }) => found !== "");
  const notOnline = isNotOnline(props);
  if (useful.length === 0) {
    return notOnline ? null : (
      <p>
        Aucun résultat pour cette recherche. Essayez{" "}
        {search.keyword === ""
          ? "d’autres critères."
          : "un autre mot-clé, ou vérifiez son orthographe."}
      </p>
    );
  }
  return (
    <>
      <p id="wider-searches-title" className="fr-mb-1w">
        {notOnline
          ? "Vous pouvez aussi :"
          : "Aucun résultat pour cette recherche. Essayez :"}
      </p>
      <ul aria-labelledby="wider-searches-title">
        {useful.map(({ label, search: wider, found }) => (
          <li key={label}>
            <Link href={pageSearchHref(wider)}>{label}</Link>
            {found !== undefined && ` (${found})`}
          </li>
        ))}
      </ul>
    </>
  );
}

// Sous le titre d'une recherche sans résultat : des liens vers des recherches
// plus larges, seulement celles qui trouvent quelque chose. Leurs comptes
// arrivent en flux, sans retarder le titre.
export function WiderSearches(props: WiderSearchesProps) {
  return (
    <Suspense
      fallback={
        isNotOnline(props) ? null : <p>Aucun résultat pour cette recherche.</p>
      }
    >
      <Suggestions {...props} />
    </Suspense>
  );
}
