import type { Metadata } from "next";
import {
  debateDescription,
  debateTitle,
} from "@/lib/debate-search/debate-titles";
import {
  searchDescription,
  searchTitle,
} from "@/lib/page-search/results-summary";
import type { PageSearch } from "@/lib/page-search/search-params";
import { searchedKeyword } from "@/lib/page-search/searched-keyword";
import { resolvePlaceForRequest } from "./resolve-place";

// Titre et description propres à chaque recherche. Les pages d'un lieu sont
// indexables (une par commune ou département) ; une recherche par mot-clé,
// filtrée (cahier, thème, format) ou affichée à la suite ne l'est pas, pour ne pas
// multiplier des pages de résultats presque vides ou en double.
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
    search.notebookId === "" &&
    search.display === "single" &&
    search.theme === undefined &&
    search.format === undefined &&
    search.filtersRemoved !== true;
  const robots = indexable ? undefined : { index: false, follow: true };
  if (search.source === "debate") {
    return {
      title: debateTitle(keyword, label, search, search.pageIndex),
      description: debateDescription(keyword, label, search),
      robots,
    };
  }
  return {
    title: searchTitle(keyword, label, search.pageIndex),
    description: searchDescription(keyword, label),
    robots,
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
