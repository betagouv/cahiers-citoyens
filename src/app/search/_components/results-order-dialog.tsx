"use client";

import { useState } from "react";
import { createModal } from "@codegouvfr/react-dsfr/Modal";
import { RESULTS_ORDER_MODAL_ID } from "./modal-ids";

// L'ordre de la liste, expliqué : il ne dépend pas du contenu.
export function ResultsOrderDialog() {
  const [modal] = useState(() =>
    createModal({ id: RESULTS_ORDER_MODAL_ID, isOpenedByDefault: false }),
  );
  return (
    <modal.Component title="Dans quel ordre sont les résultats ?" titleAs="h2">
      <p>
        D’abord les <strong>cahiers citoyens</strong>, commune par commune dans
        l’ordre alphabétique, puis page par page.
      </p>
      <p>
        Ensuite les <strong>contributions en ligne</strong>, puis les{" "}
        <strong>comptes rendus de réunions locales</strong>, du plus ancien au
        plus récent.
      </p>
      <p className="fr-mb-0">
        L’ordre ne dépend pas du contenu : aucun texte n’est mis en avant.
      </p>
    </modal.Component>
  );
}
