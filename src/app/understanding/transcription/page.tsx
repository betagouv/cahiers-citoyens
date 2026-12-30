import type { Metadata } from "next";
import { PlaceholderPage } from "@/app/_components/placeholder-page";

export const metadata: Metadata = {
  title: "Comment les cahiers sont transcrits",
};

export default function Page() {
  return (
    <PlaceholderPage
      title="Comment les cahiers sont transcrits"
      sections={[
        {
          title: "De la page manuscrite au texte",
          body: "Un logiciel reconnaît l’écriture des pages numérisées, puis des personnes relisent et corrigent le texte obtenu.",
        },
        {
          title: "Sans réécriture",
          body: "Les textes gardent les mots et l’orthographe de leurs auteurs : ils ne sont ni résumés ni reformulés.",
        },
      ]}
    />
  );
}
