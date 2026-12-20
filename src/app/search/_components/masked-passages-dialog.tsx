"use client";

import Link from "next/link";
import { useState } from "react";
import { createModal } from "@codegouvfr/react-dsfr/Modal";
import type { ReportTarget } from "@/lib/page-report/page-report";
import { InfoLine, WhyButton } from "./info-line";
import { reportModalId } from "./report-dialog";

// L'identifiant de la modale « Pourquoi certains passages sont masqués ? »
// d'une page, pour l'ouvrir aussi depuis la modale de lecture.
export function maskedModalId(target: ReportTarget): string {
  return `masked-${target.notebookId}-${target.page}`;
}

// L'avis sous la transcription. Une page qui a des passages masqués le dit, et
// son « Pourquoi ? » ouvre une modale. La modale est hors de l'avis pour ne pas
// en hériter la couleur. « Signalez-la » passe à la modale de signalement de
// la même page : le DSFR n'ouvre qu'une modale à la fois. Dans la liste
// compacte (`reportHref`), l'avis ne parle que des passages masqués, et
// « Signalez-la » mène à la page lue seule, où l'on peut la signaler.
export function MaskedPassagesDialog({
  target,
  masked,
  reportHref,
}: {
  target: ReportTarget;
  masked: boolean;
  reportHref?: string;
}) {
  const [modal] = useState(() =>
    createModal({
      id: maskedModalId(target),
      isOpenedByDefault: false,
    }),
  );
  if (!masked) {
    return reportHref === undefined ? (
      <InfoLine>Transcription de la page manuscrite.</InfoLine>
    ) : null;
  }
  return (
    <>
      <InfoLine>
        {reportHref === undefined && "Transcription de la page manuscrite. "}
        Certains passages sont masqués. <WhyButton modalId={modal.id} />
      </InfoLine>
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
          {reportHref === undefined ? (
            <button
              type="button"
              aria-controls={reportModalId(target)}
              data-fr-opened={false}
              className="p-0 text-[var(--text-action-high-blue-france)]"
            >
              Signalez-la
            </button>
          ) : (
            <Link href={reportHref}>Signalez-la</Link>
          )}
          .
        </p>
      </modal.Component>
    </>
  );
}
