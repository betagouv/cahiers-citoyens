"use client";

import { Fragment, useState } from "react";
import { createModal } from "@codegouvfr/react-dsfr/Modal";
import type { SharedPostalCode } from "@/lib/debate-search/shared-postal-codes";
import { postalCodeModalId } from "./modal-ids";

// « Les Auxons, Bonnay et Vieilley » : les noms en gras.
function MunicipalityList({ names }: { names: readonly string[] }) {
  return names.map((name, index) => (
    <Fragment key={name}>
      {index === 0 ? "" : index === names.length - 1 ? " et " : ", "}
      <strong>{name}</strong>
    </Fragment>
  ));
}

// Pourquoi une contribution n'a pas de commune : son code postal est celui de
// plusieurs. Une modale par code postal montré, ouverte par le « Pourquoi ? »
// de chaque carte qui le porte.
export function PostalCodeDialog({ shared }: { shared: SharedPostalCode }) {
  const { postalCode, municipalities } = shared;
  const [modal] = useState(() =>
    createModal({
      id: postalCodeModalId(postalCode),
      isOpenedByDefault: false,
    }),
  );
  return (
    <modal.Component
      title="Pourquoi la commune n’est pas précisée ?"
      titleAs="h2"
    >
      <p>
        Le code postal <strong>{postalCode}</strong> est partagé par{" "}
        {municipalities.length} communes :{" "}
        <MunicipalityList names={municipalities} />.
      </p>
      <p>
        Les contributions en ligne et les comptes rendus ne donnent que ce code
        postal. On ne sait donc pas de quelle commune ils viennent.
      </p>
      <p className="fr-mb-0">
        Ils s’affichent pour chacune de ces {municipalities.length} communes.
      </p>
    </modal.Component>
  );
}
