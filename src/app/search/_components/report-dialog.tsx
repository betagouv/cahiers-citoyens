"use client";

import { useState } from "react";
import { fr } from "@codegouvfr/react-dsfr";
import { createModal } from "@codegouvfr/react-dsfr/Modal";
import { ReportForm } from "@/app/report/_components/report-form";
import type { ReportTarget } from "@/lib/page-report/page-report";

// L'identifiant de la modale de signalement d'une page, pour l'ouvrir
// depuis un autre bouton.
export function reportModalId(target: ReportTarget): string {
  return `report-${target.notebookId}-${target.page}`;
}

// Le bouton « Signaler » d'une page lue et la modale DSFR qui porte le
// formulaire de signalement, une par page.
export function ReportDialog({
  target,
  notebookLabel,
}: {
  target: ReportTarget;
  notebookLabel: string;
}) {
  const [modal] = useState(() =>
    createModal({
      id: reportModalId(target),
      isOpenedByDefault: false,
    }),
  );
  return (
    <>
      <button
        type="button"
        {...modal.buttonProps}
        className={fr.cx("fr-btn", "fr-btn--tertiary-no-outline", "fr-btn--sm")}
      >
        Signaler
        <span className={fr.cx("fr-sr-only")}>
          {" "}
          la page {target.page} du {notebookLabel}
        </span>
      </button>
      <modal.Component title="Signaler une page" titleAs="h2">
        <p>
          Page signalée : {notebookLabel}, page {target.page}
        </p>
        <ReportForm target={target} />
      </modal.Component>
    </>
  );
}
