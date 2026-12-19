import type { Metadata } from "next";
import { Suspense } from "react";
import { Alert } from "@codegouvfr/react-dsfr/Alert";
import { Button } from "@codegouvfr/react-dsfr/Button";

export const metadata: Metadata = {
  title: "Connexion refusée - Administration",
  robots: { index: false, follow: false },
};

async function Reason({
  searchParams,
}: Pick<PageProps<"/auth/proconnect/refus">, "searchParams">) {
  const { motif } = await searchParams;
  return motif === "adresse" ? (
    <Alert
      severity="error"
      title="Adresse non autorisée"
      description="Votre compte ProConnect n’a pas accès à l’administration. Demandez à l’équipe d’ajouter votre adresse."
    />
  ) : (
    <Alert
      severity="error"
      title="La connexion n’a pas abouti"
      description="Elle a expiré ou ProConnect n’a pas répondu. Réessayez."
    />
  );
}

export default function Page({
  searchParams,
}: PageProps<"/auth/proconnect/refus">) {
  return (
    <div className="fr-container fr-py-6w">
      <h1>Connexion à l’administration</h1>
      <Suspense fallback={null}>
        <Reason searchParams={searchParams} />
      </Suspense>
      <Button
        className="fr-mt-4w"
        linkProps={{ href: "/auth/proconnect/connexion" }}
      >
        Réessayer avec ProConnect
      </Button>
    </div>
  );
}
