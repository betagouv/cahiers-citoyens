"use client";

import type { ReactNode } from "react";
import { headerFooterDisplayItem } from "@codegouvfr/react-dsfr/Display";
import { Header, type HeaderProps } from "@codegouvfr/react-dsfr/Header";
import { SIGN_IN_PATH } from "@/lib/admin/admin-auth";
import { authClient } from "@/lib/admin/auth-client";
import { SERVICE_TAGLINE } from "./service-tagline";

async function signOut() {
  await authClient.signOut();
  window.location.assign(SIGN_IN_PATH);
}

// L'en-tête de l'administration : pas de rubriques publiques, un retour au
// site et, avec une session ouverte, la déconnexion. Sans comptes
// configurés, `/api/auth` répond 404 et la session reste vide.
export function AdminHeader({ brandTop }: { brandTop: ReactNode }) {
  const { data: session } = authClient.useSession();
  const items: HeaderProps.QuickAccessItem[] = [
    {
      iconId: "fr-icon-arrow-go-back-line",
      text: "Retour au site",
      linkProps: { href: "/" },
    },
  ];
  if (session) {
    items.push({
      iconId: "fr-icon-logout-box-r-line",
      text: "Se déconnecter",
      buttonProps: { onClick: () => void signOut() },
    });
  }
  return (
    <Header
      brandTop={brandTop}
      serviceTitle={
        <>
          Cahiers citoyens{" "}
          <span className="fr-badge fr-badge--sm fr-badge--blue-ecume">
            Administration
          </span>
        </>
      }
      serviceTagline={SERVICE_TAGLINE}
      quickAccessItems={[...items, headerFooterDisplayItem]}
      homeLinkProps={{
        href: "/admin",
        title: "Administration - Cahiers citoyens",
      }}
    />
  );
}
