"use client";

import type { ReactNode } from "react";
import dynamic from "next/dynamic";
import { useSelectedLayoutSegment } from "next/navigation";
import { headerFooterDisplayItem } from "@codegouvfr/react-dsfr/Display";
import { Header, type HeaderProps } from "@codegouvfr/react-dsfr/Header";
import { SERVICE_TAGLINE } from "./service-tagline";
import { HeaderNavigation } from "./header-navigation";

// Chargé à part : le client d'authentification ne pèse pas sur les pages
// publiques.
const AdminHeader = dynamic(() =>
  import("./admin-header").then(({ AdminHeader }) => AdminHeader),
);

// Le segment résolu par le routeur choisit l'en-tête, comme pour la
// navigation : connu au build, il ne suspend pas.
export function SiteHeader({
  brandTop,
  homeLinkProps,
}: {
  brandTop: ReactNode;
  homeLinkProps: HeaderProps["homeLinkProps"];
}) {
  if (useSelectedLayoutSegment() === "admin") {
    return <AdminHeader brandTop={brandTop} />;
  }
  return (
    <Header
      brandTop={brandTop}
      serviceTitle="Cahiers citoyens"
      serviceTagline={SERVICE_TAGLINE}
      quickAccessItems={[headerFooterDisplayItem]}
      homeLinkProps={homeLinkProps}
      navigation={<HeaderNavigation />}
    />
  );
}
