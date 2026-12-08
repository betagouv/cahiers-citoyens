import type { MunicipalityNotebook } from "./municipality-notebooks";
import type { ExportedPage } from "./reader-pages";

export interface ExportContent {
  placeLabel: string;
  keyword: string;
  notebooks: readonly Pick<MunicipalityNotebook, "id" | "label">[];
  pages: readonly ExportedPage[];
}

// Les pages d'une commune en texte brut : un en-tête, puis chaque page sous
// « Cahier 1, page 3 (identifiant) », dans l'ordre de la lecture à l'écran.
export function exportText({
  placeLabel,
  keyword,
  notebooks,
  pages,
}: ExportContent): string {
  const labels = new Map(notebooks.map((notebook) => [notebook.id, notebook]));
  const header = [
    `Cahiers citoyens de ${placeLabel}`,
    "Transcription des pages manuscrites du Grand Débat national (2019).",
    ...(keyword === "" ? [] : [`Pages qui contiennent « ${keyword} ».`]),
  ].join("\n");
  const sections = pages.map((page) => {
    const label = labels.get(page.notebookId)?.label ?? "Cahier";
    const text = page.text === "" ? "(Aucun texte transcrit.)" : page.text;
    return `${label}, page ${page.number} (${page.notebookId})\n\n${text}`;
  });
  return `${[header, ...sections].join("\n\n----\n\n")}\n`;
}

export function exportFileName(placeCode: string): string {
  return `cahiers-citoyens-${placeCode}.txt`;
}
