import {
  type PageSearch,
  RESULTS_PER_PAGE,
  pageSearchHref,
} from "@/lib/page-search/search-params";
import { PerPageSelect } from "./per-page-select";

// Le choix du nombre de résultats par écran, chaque valeur menant au premier
// écran de la même recherche.
export function PerPageControl({ search }: { search: PageSearch }) {
  return (
    <PerPageSelect
      current={search.perPage}
      hrefs={RESULTS_PER_PAGE.map((perPage) => ({
        perPage,
        href: pageSearchHref({ ...search, perPage, pageIndex: 1 }),
      }))}
    />
  );
}
