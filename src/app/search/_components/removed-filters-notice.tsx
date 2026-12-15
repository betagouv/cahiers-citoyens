import { Alert } from "@codegouvfr/react-dsfr/Alert";

// Dit que les sous-filtres du Grand Débat sont partis avec leur source. La
// zone `status` reste en place sans avis : un lecteur d'écran l'annonce quand
// il y apparaît.
export function RemovedFiltersNotice({ shown }: { shown: boolean }) {
  return (
    <div role="status">
      {shown && (
        <Alert
          severity="info"
          small
          className="fr-mb-3w"
          description="Les filtres thème et format ne s’appliquent qu’au Grand Débat : votre sélection a été retirée."
        />
      )}
    </div>
  );
}
