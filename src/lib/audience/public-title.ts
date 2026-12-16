import { type SearchMode, searchMode } from "./search-mode";

const SEARCH_TITLES: Record<SearchMode, string> = {
  theme: "Recherche par thème",
  keyword: "Recherche par mot-clé",
  browse: "Recherche par lieu",
  question: "Recherche par question",
};

// Le titre envoyé à Matomo. Celui d'une recherche vient de son adresse, jamais
// du document, qui cite le mot-clé entre guillemets français. Pendant une
// navigation, l'ancien titre reste quelques instants sur la page suivante :
// tout titre avec un guillemet est donc écarté. Chaîne vide : pas encore de
// titre sûr.
export function publicTitle(url: string, documentTitle: string): string {
  const mode = searchMode(url);
  if (mode !== undefined) return SEARCH_TITLES[mode];
  return documentTitle.includes("«") ? "" : documentTitle;
}
