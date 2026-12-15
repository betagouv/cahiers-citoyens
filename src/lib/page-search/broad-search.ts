import { formatNumber } from "@/lib/format";
import { parseKeywordQuery } from "./keyword-query";

// Au-delà, personne ne lit la liste : la page propose d'affiner.
export const MAX_READABLE_RESULTS = 10_000;

// « Plus de 10 000 résultats. Affinez avec un lieu ou une expression entre
// guillemets. », sans les conseils déjà suivis. `undefined` quand la recherche
// est assez précise, sans mot-clé, ou quand il n'y a plus rien à conseiller.
// `withDebate` : le titre au-dessus ne compte que les pages des cahiers, le
// total aussi les contributions montrées dessous.
export function broadSearchAdvice(
  total: number,
  keyword: string,
  hasPlace: boolean,
  withDebate: boolean,
): string | undefined {
  if (keyword === "" || total <= MAX_READABLE_RESULTS) return undefined;
  const hasPhrase = parseKeywordQuery(keyword).terms.some(
    ({ kind }) => kind === "phrase",
  );
  const advice = [
    ...(hasPlace ? [] : ["un lieu"]),
    ...(hasPhrase ? [] : ["une expression entre guillemets"]),
  ];
  if (advice.length === 0) return undefined;
  const scope = withDebate ? " avec ceux du Grand Débat" : "";
  return `Plus de ${formatNumber(MAX_READABLE_RESULTS)} résultats${scope}. Affinez avec ${advice.join(" ou ")}.`;
}
