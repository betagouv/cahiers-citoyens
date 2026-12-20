import type { ReportTarget } from "@/lib/page-report/page-report";

// Les identifiants des modales DSFR ouvertes par un bouton rendu côté serveur
// (`aria-controls`) : hors des modules client, que le serveur ne peut appeler.

export const RESULTS_ORDER_MODAL_ID = "results-order";

export function postalCodeModalId(postalCode: string): string {
  return `postal-code-${postalCode}`;
}

// La modale « Originale et transcription » d'une page.
export function originalPageModalId(target: ReportTarget): string {
  return `original-${target.notebookId}-${target.page}`;
}
