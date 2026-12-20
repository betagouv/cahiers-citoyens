import type { ReactNode } from "react";
import Archive from "@codegouvfr/react-dsfr/picto/Archive";
import Binders from "@codegouvfr/react-dsfr/picto/Binders";
import Document from "@codegouvfr/react-dsfr/picto/Document";
import EyeOff from "@codegouvfr/react-dsfr/picto/EyeOff";
import type { Overview } from "@/lib/admin/dashboard";
import { formatNumber } from "@/lib/format";
import { BOX } from "./admin-styles";

interface Holding {
  picto: ReactNode;
  value: number;
  label: [string, string];
  hint: string;
}

function perNotebook(pages: number, notebooks: number): string {
  if (notebooks === 0) return "aucun cahier en ligne";
  const ratio = new Intl.NumberFormat("fr-FR", {
    maximumFractionDigits: 1,
  }).format(pages / notebooks);
  return `${ratio} par cahier`;
}

// Le fonds en ligne : cahiers et pages publiés, masqués, retirés.
export function HoldingsTiles({
  overview,
  recentNotebooks,
}: {
  overview: Overview;
  // Nouveaux cahiers des 30 derniers jours.
  recentNotebooks: number;
}) {
  const holdings: Holding[] = [
    {
      picto: <Document fontSize="3.5rem" />,
      value: overview.publishedNotebooks,
      label: ["cahier en ligne", "cahiers en ligne"],
      hint: `+${formatNumber(recentNotebooks)} en 30 jours`,
    },
    {
      picto: <Binders fontSize="3.5rem" />,
      value: overview.visiblePages,
      label: ["page en ligne", "pages en ligne"],
      hint: perNotebook(overview.visiblePages, overview.publishedNotebooks),
    },
    {
      picto: <EyeOff fontSize="3.5rem" />,
      value: overview.hiddenPages,
      label: ["page masquée", "pages masquées"],
      hint: "après signalement",
    },
    {
      picto: <Archive fontSize="3.5rem" />,
      value: overview.withdrawnNotebooks,
      label: ["cahier retiré", "cahiers retirés"],
      hint: "par un dépôt",
    },
  ];
  return (
    <section aria-labelledby="fonds-title">
      <h2 id="fonds-title" className="fr-h4">
        Le fonds en ligne
      </h2>
      <ul className="fr-grid-row fr-grid-row--gutters fr-raw-list">
        {holdings.map(({ picto, value, label: [one, many], hint }) => (
          <li key={one} className="fr-col-12 fr-col-sm-6 fr-col-lg-3">
            <div className={`${BOX} flex items-center gap-4 !p-5`}>
              {picto}
              <p className="fr-text--sm fr-mb-0">
                <span className="fr-h3 fr-mb-0 block">
                  {formatNumber(value)}
                </span>
                {value > 1 ? many : one}
                <br />
                <span className="fr-hint-text">{hint}</span>
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
