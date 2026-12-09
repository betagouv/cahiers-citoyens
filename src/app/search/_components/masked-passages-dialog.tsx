"use client";

import { useState } from "react";
import { fr } from "@codegouvfr/react-dsfr";
import { createModal } from "@codegouvfr/react-dsfr/Modal";
import type { ReportTarget } from "@/lib/page-report/page-report";
import { reportModalId } from "./report-dialog";

// L'avis sous la transcription, et son « Pourquoi ? » qui ouvre une modale
// sur les passages masqués. La modale est hors de l'avis pour ne pas en
// hériter la couleur. « Signalez-la » passe à la modale de signalement de la
// même page : le DSFR n'ouvre qu'une modale à la fois. Sans
// `data-fr-opened`, le DSFR traite le bouton comme un bouton de fermeture.
export function MaskedPassagesDialog({ target }: { target: ReportTarget }) {
  const [modal] = useState(() =>
    createModal({
      id: `masked-${target.notebookId}-${target.page}`,
      isOpenedByDefault: false,
    }),
  );
  return (
    <>
      <p className="fr-text--sm fr-mb-0 flex items-start gap-1 text-[var(--text-label-brown-opera)]">
        <span
          aria-hidden="true"
          className={`${fr.cx("fr-icon-information-fill", "fr-icon--sm")} flex h-6 shrink-0 items-center text-[var(--brown-opera-main-680)]`}
        />
        <span>
          Transcription de la page manuscrite. Certains passages sont masqués.{" "}
          <button
            type="button"
            {...modal.buttonProps}
            className="p-0 text-[var(--text-action-high-blue-france)] underline"
          >
            Pourquoi ?
          </button>
        </span>
      </p>
      <modal.Component
        title="Pourquoi certains passages sont masqués ?"
        titleAs="h2"
      >
        <p>
          Les cahiers contiennent parfois des informations qui permettent de
          reconnaître une personne : un nom, une adresse, un numéro de
          téléphone, une signature.
        </p>
        <p>
          Avant la mise en ligne, le Campus Condorcet les a masquées, sur la
          page originale comme dans la transcription. Le reste du texte est
          publié tel qu’il a été écrit.
        </p>
        <p className="fr-mb-0">
          Une information personnelle n’a pas été masquée ?{" "}
          <button
            type="button"
            aria-controls={reportModalId(target)}
            data-fr-opened={false}
            className="p-0 text-[var(--text-action-high-blue-france)]"
          >
            Signalez-la
          </button>
          .
        </p>
      </modal.Component>
    </>
  );
}
