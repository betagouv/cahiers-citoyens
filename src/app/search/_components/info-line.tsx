import type { ReactNode } from "react";
import { fr } from "@codegouvfr/react-dsfr";

// Une ligne d'information brune sous un texte, précédée de l'icône
// information : « Transcription de la page manuscrite. », « Commune non
// précisée. Pourquoi ? ».
export function InfoLine({ children }: { children: ReactNode }) {
  return (
    <p className="fr-text--sm fr-mb-0 flex items-start gap-1 text-[var(--text-label-brown-opera)]">
      <span
        aria-hidden="true"
        className={`${fr.cx("fr-icon-information-fill", "fr-icon--sm")} flex h-6 shrink-0 items-center text-[var(--brown-opera-sun-395-moon-820-hover)]`}
      />
      <span>{children}</span>
    </p>
  );
}

// Le bouton souligné « Pourquoi ? » qui ouvre une modale DSFR `modalId`.
// Sans `data-fr-opened`, le DSFR le traite comme un bouton de fermeture.
export function WhyButton({
  modalId,
  children = "Pourquoi ?",
}: {
  modalId: string;
  children?: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-controls={modalId}
      data-fr-opened={false}
      className="p-0 text-[var(--text-action-high-blue-france)] underline"
    >
      {children}
    </button>
  );
}
