import { fr } from "@codegouvfr/react-dsfr";
import { broadSearchAdvice } from "@/lib/page-search/broad-search";

// Sous le titre d'une recherche trop large, comment l'affiner.
export function BroadSearchNotice({
  total,
  keyword,
  hasPlace,
}: {
  // Les résultats de toutes les sources montrées.
  total: number;
  keyword: string;
  hasPlace: boolean;
}) {
  const advice = broadSearchAdvice(total, keyword, hasPlace);
  if (advice === undefined) return null;
  return (
    <p className={`${fr.cx("fr-text--sm")} text-[var(--text-mention-grey)]`}>
      {advice}
    </p>
  );
}
