import type { OnlineDepartment } from "./departments";

const monthFormat = new Intl.DateTimeFormat("fr-FR", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

// « 34 départements sur 101 ont leurs cahiers en ligne. » La phrase en gras
// de « Ce qui est en ligne », ou l'état vide sans cahier publié.
export function onlineSummary(
  departments: readonly OnlineDepartment[],
  departmentTotal: number,
): string {
  const online = departments.length;
  if (online === 0)
    return "Aucun cahier n'est encore consultable. Les cahiers sont mis en ligne progressivement, département par département.";
  return online === 1
    ? `1 département sur ${departmentTotal} a ses cahiers en ligne.`
    : `${online} départements sur ${departmentTotal} ont leurs cahiers en ligne.`;
}

// Le titre des étiquettes : « Mis en ligne en avril 2027 », pour « 2027-04 ».
export function publishedMonthTitle(month: string): string {
  return `Mis en ligne en ${monthFormat.format(new Date(`${month}-01T00:00:00Z`))}`;
}

// Le lien vers `/publication` : « Voir les 34 départements en ligne et ceux à venir ».
export function publicationLinkLabel(online?: number): string {
  if (online === undefined)
    return "Voir l'état de publication de tous les départements";
  if (online === 0) return "Voir les départements à venir";
  return online === 1
    ? "Voir le département en ligne et ceux à venir"
    : `Voir les ${online} départements en ligne et ceux à venir`;
}
