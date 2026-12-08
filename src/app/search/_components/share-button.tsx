"use client";

import { useState } from "react";
import { Button } from "@codegouvfr/react-dsfr/Button";
import { type ShareOutcome, shareLink } from "./share-link";

const STATUS_TEXT: Record<ShareOutcome, string> = {
  shared: "",
  copied: "Lien copié dans le presse-papiers.",
  failed: "Copiez l’adresse de la page pour la partager.",
};

// « Partager » : le lien de la page en cours, par la feuille de partage du
// système ou le presse-papiers. Le résultat s'annonce dans une zone `status`.
export function ShareButton({ title }: { title: string }) {
  const [outcome, setOutcome] = useState<ShareOutcome>("shared");
  async function share() {
    setOutcome(await shareLink(navigator, title, window.location.href));
  }
  return (
    <>
      <Button priority="tertiary" onClick={() => void share()}>
        Partager
      </Button>
      <p role="status" className="fr-sr-only">
        {STATUS_TEXT[outcome]}
      </p>
    </>
  );
}
