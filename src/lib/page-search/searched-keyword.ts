import { cache } from "react";
import { correctKeyword } from "./correct-keyword";

async function findSearchedKeyword(
  keyword: string,
  exact: boolean,
): Promise<string> {
  if (keyword === "" || exact) return keyword;
  return (await correctKeyword(keyword)) ?? keyword;
}

// Le mot-clé réellement cherché : la saisie corrigée, ou la saisie telle
// quelle avec `?exact=1`. Pages, contributions, comptes, surlignage et export
// partent tous de lui ; l'URL et le formulaire gardent la saisie. Mis en cache
// le temps d'une requête : le titre de l'onglet et la page le lisent.
export const searchedKeyword = cache(findSearchedKeyword);
