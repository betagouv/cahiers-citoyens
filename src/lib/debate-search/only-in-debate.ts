import { countPages } from "@/lib/page-search/count-pages";
import type { PlaceCodes } from "@/lib/page-search/place-codes";
import { countContributions } from "./list-contributions";

// « Toutes les sources » : le mot-clé n'est dans aucune page du lieu, mais
// dans des contributions du Grand Débat. Les contributions passent alors en
// tête, plutôt que l'avis « n'est pas un mot des cahiers ».
export async function onlyInDebate(
  place: PlaceCodes | undefined,
  keyword: string,
): Promise<boolean> {
  if (keyword === "") return false;
  const [pages, contributions] = await Promise.all([
    countPages(place, keyword),
    countContributions(place, keyword),
  ]);
  return pages === 0 && contributions > 0;
}
