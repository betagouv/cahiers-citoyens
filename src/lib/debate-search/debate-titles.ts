import { type DebateFilters, hasDebateFilters } from "./debate-filters";
import { filtersPhrase } from "./labels";

// Titre de l'onglet de `?source=debate`, le pendant de `searchTitle`.
export function debateTitle(
  keyword: string,
  placeLabel: string | undefined,
  filters: DebateFilters,
  pageIndex: number,
): string {
  if (
    keyword === "" &&
    placeLabel === undefined &&
    !hasDebateFilters(filters)
  ) {
    return "Rechercher";
  }
  const where = placeLabel === undefined ? "" : ` à ${placeLabel}`;
  const subject =
    keyword === ""
      ? `Grand Débat${where}`
      : `« ${keyword} »${where} dans le Grand Débat`;
  const page = pageIndex > 1 ? `, page ${pageIndex}` : "";
  return `${subject}${filtersPhrase(filters)}${page}`;
}

// Description de la page, le pendant de `searchDescription`.
export function debateDescription(
  keyword: string,
  placeLabel: string | undefined,
  filters: DebateFilters,
): string {
  const where = placeLabel === undefined ? "" : ` à ${placeLabel}`;
  const containing = keyword === "" ? "" : ` qui contiennent « ${keyword} »`;
  return `Les contributions au Grand Débat national de 2019${where}${containing}${filtersPhrase(filters)}.`;
}
