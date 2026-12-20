import { CallOut } from "@codegouvfr/react-dsfr/CallOut";

// Une commune dont aucun cahier n'est encore en ligne : l'appel à rejoindre
// les collectifs qui les publient, au-dessus de ses contributions.
export function NoNotebookCallout({
  municipality,
  titleAs,
}: {
  municipality: string;
  titleAs: "h2" | "h3";
}) {
  return (
    <CallOut
      title={`Pas encore de cahier citoyen en ligne pour ${municipality}`}
      titleAs={titleAs}
      colorVariant="purple-glycine"
      buttonProps={{
        linkProps: { href: "/publication" },
        children: "Rejoindre un collectif",
      }}
      className="fr-mb-0 shadow-[0_2px_6px_rgba(0,0,18,0.32)]"
    >
      Des collectifs citoyens aident à mettre les cahiers en ligne.
      Rejoignez-les.
    </CallOut>
  );
}
