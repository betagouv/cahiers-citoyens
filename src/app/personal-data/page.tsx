import type { Metadata } from "next";
import { PlaceholderPage } from "@/app/_components/placeholder-page";

export const metadata: Metadata = { title: "Données personnelles" };

export default function Page() {
  return (
    <PlaceholderPage
      title="Données personnelles"
      sections={[
        {
          title: "Données des cahiers",
          body: "Les informations permettant d'identifier une personne dans les cahiers sont masquées avant publication.",
        },
        {
          title: "Données de navigation",
          body: "Le site mesure sa fréquentation avec Matomo, sans déposer de cookie. Ces statistiques servent seulement à améliorer le site.",
        },
        {
          title: "Recherches",
          body: "Pour savoir ce que les visiteurs cherchent, le site transmet à Matomo les mots-clés faits de mots courants dans les cahiers et les contributions, le nombre de résultats et les filtres utilisés. Un mot-clé de plus de quatre mots, ou qui contient un mot rare, un chiffre, une adresse électronique ou un prénom courant suivi d'un nom, est remplacé par une mention générale. Un prénom ou un nom très courant, saisi seul, peut donc être transmis. Le texte des questions posées en langage courant, lui, n'est jamais transmis à Matomo.",
        },
        {
          title: "Vos droits",
          body: "Les modalités d'exercice de vos droits seront précisées ici.",
        },
      ]}
    />
  );
}
