import type { ReactNode } from "react";
import { Breadcrumb } from "@codegouvfr/react-dsfr/Breadcrumb";
import { QuotesBackdrop } from "@/app/_components/quotes-backdrop";
import type { SearchBreadcrumb } from "@/lib/page-search/search-breadcrumb";

// Le bandeau des résultats : fil d'Ariane et formulaire sur le fond et le
// motif de guillemets de l'accueil.
export function SearchBanner({
  breadcrumb,
  children,
}: {
  breadcrumb: SearchBreadcrumb;
  children: ReactNode;
}) {
  return (
    <div className="relative border-b border-[var(--border-default-grey)] bg-[var(--brown-opera-925-125)]">
      <QuotesBackdrop variant="hero" />
      <div className="fr-container fr-pb-5w relative">
        <Breadcrumb
          className="fr-mt-0 fr-mb-1w fr-pt-7v"
          currentPageLabel={breadcrumb.current}
          homeLinkProps={{ href: "/" }}
          segments={breadcrumb.segments.map((segment) => ({
            label: segment.label,
            linkProps: { href: segment.href },
          }))}
        />
        <div className="bg-[var(--background-default-grey)] px-4 pt-4 pb-6 shadow-[0_4px_16px_rgba(0,0,18,0.12)] md:px-8">
          {children}
        </div>
      </div>
    </div>
  );
}
