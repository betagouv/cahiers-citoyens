import { fr } from "@codegouvfr/react-dsfr";
import { broadSearchAdvice } from "@/lib/page-search/broad-search";

// Sous le titre d'une recherche trop large, comment l'affiner.
export function BroadSearchNotice({
  total,
  keyword,
  hasPlace,
  withDebate = false,
}: {
  // Les résultats de toutes les sources montrées.
  total: number;
  keyword: string;
  hasPlace: boolean;
  // Le total ajoute les contributions aux pages que compte le titre.
  withDebate?: boolean;
}) {
  const advice = broadSearchAdvice(total, keyword, hasPlace, withDebate);
  if (advice === undefined) return null;
  return (
    <p className={`${fr.cx("fr-text--sm")} text-[var(--text-mention-grey)]`}>
      {advice}
    </p>
  );
}
