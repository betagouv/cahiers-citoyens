import { parsePageNumber } from "../page-number";

export type AdminSearchParams = Record<string, string | string[] | undefined>;

// La page demandée d'une liste paginée : `?page=2`.
export function parseListPage(params: AdminSearchParams): number {
  return parsePageNumber(params.page);
}

// L'adresse d'une page de liste. La première page n'a pas de paramètre.
export function listHref(
  path: string,
  page: number,
  extra: Record<string, string> = {},
): string {
  const params = new URLSearchParams(extra);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query === "" ? path : `${path}?${query}`;
}

// Nombre de pages d'un tableau, une au moins.
export function pageCount(total: number, size: number): number {
  return Math.max(1, Math.ceil(total / size));
}

// Lignes à sauter pour la page demandée.
export function sliceOf(page: number, size: number) {
  return { limit: size, offset: (page - 1) * size };
}
