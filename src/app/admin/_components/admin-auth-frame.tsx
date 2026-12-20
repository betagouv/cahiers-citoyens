import type { ReactNode } from "react";
import { QuotesBackdrop } from "@/app/_components/quotes-backdrop";
import { RAISED } from "./admin-styles";

// Les pages de connexion : le bandeau de l'administration, le formulaire
// dans une carte blanche, comme la recherche sur l'accueil du site.
export function AdminAuthFrame({
  title,
  wide = false,
  children,
}: {
  title: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <section className="relative bg-[linear-gradient(240deg,var(--brown-opera-925-125)_26%,var(--brown-opera-950-100)_83%)]">
      <QuotesBackdrop variant="hero" />
      <div className="fr-container fr-py-8w relative">
        <div className="fr-grid-row fr-grid-row--center">
          <div className={`fr-col-12 ${wide ? "fr-col-md-8" : "fr-col-md-6"}`}>
            <div className={`${RAISED} fr-p-4w`}>
              <h1 className="fr-h3">{title}</h1>
              {children}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
