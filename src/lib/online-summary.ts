import { formatNumber } from "./format";
import { type OnlineDepartment, isOverseasDepartment } from "./departments";

// Où lire des cahiers : « 7 départements et les outre-mer », les départements
// d'outre-mer regroupés comme sur les étiquettes.
function onlinePlaces(departments: readonly OnlineDepartment[]): string {
  const mainland = departments.filter(
    (department) => !isOverseasDepartment(department.code),
  ).length;
  const overseas = mainland < departments.length;
  const counted = mainland === 1 ? "1 département" : `${mainland} départements`;
  if (mainland === 0) return "les outre-mer";
  return overseas ? `${counted} et les outre-mer` : counted;
}

// La phrase de « Ce qui est en ligne », ou l'état vide sans cahier publié.
export function onlineSummary(
  departments: readonly OnlineDepartment[],
): string {
  if (departments.length === 0)
    return "Aucun cahier n’est encore consultable. Les cahiers sont mis en ligne progressivement, département par département.";
  return `Les cahiers sont consultables aujourd’hui dans ${onlinePlaces(departments)}.`;
}

// Le résumé de la page Publication : « 1 030 cahiers en ligne dans
// 7 départements et les outre-mer ».
export function publicationSummary(
  departments: readonly OnlineDepartment[],
): string {
  const total = departments.reduce(
    (sum, department) => sum + department.notebookCount,
    0,
  );
  if (total === 0) return "Aucun cahier n’est encore en ligne.";
  const notebooks =
    total === 1
      ? "1 cahier en ligne"
      : `${formatNumber(total)} cahiers en ligne`;
  return `${notebooks} dans ${onlinePlaces(departments)}`;
}
