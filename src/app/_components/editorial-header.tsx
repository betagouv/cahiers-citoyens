import type { ReactNode } from "react";
import { Breadcrumb } from "@codegouvfr/react-dsfr/Breadcrumb";

interface EditorialHeaderProps {
  title: string;
  updatedOn: string;
  pictogram: ReactNode;
  breadcrumbSegments: { label: string; href: string }[];
  // `start` : texte aligné à gauche sur 8 colonnes, pour une page qui a un
  // contenu pleine largeur sous l'en-tête ; `centered` (défaut) : 8 colonnes,
  // décalage de 2.
  column?: "centered" | "start";
  // Le dernier élément du fil d'Ariane, quand il diffère du titre.
  currentPageLabel?: string;
  // Le chapô, sous la date de mise à jour.
  lead?: ReactNode;
}

// L'en-tête des pages éditoriales : fil d'Ariane, pictogramme, titre et date
// de mise à jour sur le fond opéra et son motif de guillemets.
export function EditorialHeader({
  title,
  updatedOn,
  pictogram,
  breadcrumbSegments,
  column = "centered",
  currentPageLabel = title,
  lead,
}: EditorialHeaderProps) {
  return (
    <div className="relative overflow-hidden bg-[var(--brown-opera-950-100)]">
      <EditorialBackdrop />
      <div className="fr-container fr-pt-2w fr-pb-6w relative">
        <Breadcrumb
          className="fr-mt-0 fr-mb-3w"
          currentPageLabel={currentPageLabel}
          homeLinkProps={{ href: "/" }}
          segments={breadcrumbSegments.map((segment) => ({
            label: segment.label,
            linkProps: { href: segment.href },
          }))}
        />
        <div className="fr-grid-row">
          <div
            className={`fr-col-12 fr-col-lg-8 flex flex-col gap-4 ${column === "centered" ? "fr-col-offset-lg-2" : ""}`}
          >
            {pictogram}
            <h1 className="fr-mb-0">{title}</h1>
            <p className="fr-text--sm fr-mb-0 text-[var(--text-mention-grey)]">
              Mis à jour le {updatedOn}
            </p>
            {lead && <p className="fr-text--lead fr-mb-0">{lead}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

// Les deux groupes de guillemets de la maquette, inclinés de 20° dans un
// cadre de 1 440 × 600 px centré sur l'en-tête (26 px au-dessus du milieu) :
// les positions sont celles de leur centre dans ce cadre.
function EditorialBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="quotes-backdrop--hero pointer-events-none absolute top-[calc(50%-26px)] left-1/2 h-[600px] w-[1440px] -translate-x-1/2 -translate-y-1/2"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- SVG décoratif, sans optimisation à attendre de next/image */}
      <img
        src="/images/editorial-backdrop-top.svg"
        alt=""
        width={722.524}
        height={477.273}
        className="absolute top-[-186.53px] left-[819.25px] max-w-none -rotate-20"
      />
      {/* eslint-disable-next-line @next/next/no-img-element -- SVG décoratif, sans optimisation à attendre de next/image */}
      <img
        src="/images/editorial-backdrop-bottom.svg"
        alt=""
        width={1054.38}
        height={466.192}
        className="absolute top-[286.83px] left-[732.74px] max-w-none -rotate-20"
      />
    </div>
  );
}
