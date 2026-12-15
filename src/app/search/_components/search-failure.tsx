"use client";

import { fr } from "@codegouvfr/react-dsfr";
import { Button } from "@codegouvfr/react-dsfr/Button";
import type { MouseEvent } from "react";

// La recherche a échoué, ou dépassé son délai. `role="alert"` la fait annoncer
// dès qu'elle remplace les résultats ; le composant `Alert` du DSFR porte déjà
// ce rôle et ferait lire deux fois. `onRetry` relance le rendu du serveur pour
// la même URL.
export function SearchFailure({ onRetry }: { onRetry: () => void }) {
  function retry(event: MouseEvent<HTMLElement>) {
    // Le bouton va disparaître : le focus passe à la zone des résultats, qui
    // reste.
    event.currentTarget
      .closest<HTMLElement>('[role="region"][tabindex="-1"]')
      ?.focus();
    onRetry();
  }
  return (
    <div role="alert">
      <h1 className={fr.cx("fr-h3")}>La recherche n’a pas abouti</h1>
      <div
        className={fr.cx(
          "fr-alert",
          "fr-alert--error",
          "fr-alert--sm",
          "fr-mb-3w",
        )}
      >
        <p>Vos critères sont conservés. Réessayez dans un instant.</p>
      </div>
      <Button onClick={retry}>Réessayer</Button>
    </div>
  );
}
