import type { Metadata } from "next";
import { PlaceholderPage } from "@/app/_components/placeholder-page";

export const metadata: Metadata = {
  title: "Pourquoi des passages sont masqués",
};

export default function Page() {
  return (
    <PlaceholderPage
      title="Pourquoi des passages sont masqués"
      sections={[
        {
          title: "Protéger les personnes",
          body: "Avant la publication, les noms, adresses et autres informations qui permettent d’identifier une personne sont masqués.",
        },
        {
          title: "Ce qui reste lisible",
          body: "Le reste du texte est publié tel quel, pour garder le sens de chaque contribution.",
        },
      ]}
    />
  );
}
