// `?page=` vient de l'URL : toute valeur autre qu'un entier ≥ 1 ramène à la page 1.
export function parsePageNumber(raw: string | string[] | undefined): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value === undefined || !/^\d+$/.test(value)) return 1;
  return Math.max(1, Number(value));
}
