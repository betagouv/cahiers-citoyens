import type { Metadata } from "next";
import {
  searchDescription,
  searchTitle,
} from "@/lib/page-search/results-summary";
import {
  type PageSearch,
  RESULTS_PER_PAGE,
} from "@/lib/page-search/search-params";
import { searchedKeyword } from "@/lib/page-search/searched-keyword";
import { resolvePlaceForRequest } from "./resolve-place";

// Titre et description propres à chaque recherche. Les résultats d'un lieu
// sont indexables (une page par commune ou département) ; une recherche par
// mot-clé, par source, par pages plus longues ou un résultat lu seul ne l'est
// pas, pour ne pas multiplier des pages de résultats presque vides ou en double.
async function describeSearch(search: PageSearch): Promise<Metadata> {
  const [resolution, keyword] = await Promise.all([
    resolvePlaceForRequest(search.place),
    searchedKeyword(search.keyword, search.exact),
  ]);
  const label =
    resolution.status === "found" ? resolution.place.displayName : undefined;
  const indexable =
    resolution.status === "found" &&
    search.keyword === "" &&
    search.source === "all" &&
    search.perPage === RESULTS_PER_PAGE[0] &&
    search.result === undefined;
  return {
    title: searchTitle(keyword, label, search.pageIndex),
    description: searchDescription(keyword, label),
    robots: indexable ? undefined : { index: false, follow: true },
  };
}

// Sans base, un titre général : une erreur levée ici remplacerait toute la
// page, formulaire compris.
export async function pageSearchMetadata(
  search: PageSearch,
): Promise<Metadata> {
  try {
    return await describeSearch(search);
  } catch (error) {
    console.error("Recherche : titre de la page en échec", error);
    return { title: "Rechercher", robots: { index: false, follow: true } };
  }
}
