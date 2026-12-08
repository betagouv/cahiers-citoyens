import type { Metadata } from "next";
import { PlaceholderPage } from "@/app/_components/placeholder-page";

export const metadata: Metadata = { title: "Signaler une page" };

// Cible du bouton « Signaler » de la carte de lecture, en attendant un
// circuit de signalement.
export default function Page() {
  return (
    <PlaceholderPage
      title="Signaler une page"
      sections={[
        {
          title: "Ce que vous pouvez signaler",
          body: "Une transcription qui ne correspond pas à la page manuscrite, une image illisible, ou un contenu qui ne devrait pas être publié.",
        },
        {
          title: "Comment signaler",
          body: "Les modalités de signalement seront précisées ici.",
        },
      ]}
    />
  );
}
