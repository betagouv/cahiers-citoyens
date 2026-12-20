import { CallOut } from "@codegouvfr/react-dsfr/CallOut";

// Une commune dont aucun cahier n'est encore en ligne : l'appel à rejoindre
// les collectifs qui les publient, au-dessus de ses contributions.
export function NoNotebookCallout({ municipality }: { municipality: string }) {
  return (
    <CallOut
      title={`Pas encore de cahier citoyen en ligne pour ${municipality}`}
      titleAs="h3"
      colorVariant="purple-glycine"
      buttonProps={{
        linkProps: { href: "/publication" },
        children: "Rejoindre un collectif",
      }}
      className="fr-mb-0 shadow-[var(--overlap-shadow)]"
    >
      Des collectifs citoyens aident à mettre les cahiers en ligne.
      Rejoignez-les.
    </CallOut>
  );
}
