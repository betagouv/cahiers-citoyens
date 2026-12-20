import { type ReactNode, Suspense } from "react";
import { connection } from "next/server";
import { Badge } from "@codegouvfr/react-dsfr/Badge";
import { Button } from "@codegouvfr/react-dsfr/Button";
import type { FrIconClassName } from "@codegouvfr/react-dsfr";
import { QuotesBackdrop } from "@/app/_components/quotes-backdrop";
import { getDatabase } from "@/db/client";
import { readReportCounts } from "@/lib/admin/dashboard";
import { formatNumber } from "@/lib/format";
import { currentAdmin } from "../current-admin";

const SECTIONS = [
  { href: "/admin", label: "Vue d’ensemble", icon: "fr-icon-dashboard-3-line" },
  {
    href: "/admin/signalements",
    label: "Signalements",
    icon: "fr-icon-flag-line",
  },
  {
    href: "/admin/depots",
    label: "Dépôts",
    icon: "fr-icon-inbox-archive-line",
  },
  {
    href: "/admin/recherches",
    label: "Recherches",
    icon: "fr-icon-search-line",
  },
] as const satisfies readonly {
  href: string;
  label: string;
  icon: FrIconClassName;
}[];

export type AdminSection = (typeof SECTIONS)[number]["href"];

// Le compte connecté, ou l'accès ouvert quand aucun compte n'est configuré.
async function AdminUser() {
  const admin = await currentAdmin();
  if (admin === undefined) return null;
  return (
    <div className="fr-text--sm fr-mb-0 md:text-right">
      <p className="fr-mb-1v">
        <span
          className="fr-icon-account-circle-fill fr-mr-1v"
          aria-hidden="true"
        />
        {admin.mode === "accounts" ? admin.handler : "Accès sans compte"}
      </p>
      {admin.mode === "accounts" ? (
        <Badge severity="success" small>
          Double authentification active
        </Badge>
      ) : (
        <Badge severity="warning" small>
          Aucun compte configuré
        </Badge>
      )}
    </div>
  );
}

async function OpenReportsBadge() {
  await connection();
  const { open } = await readReportCounts(getDatabase());
  if (open === 0) return null;
  return (
    <span className="fr-badge fr-badge--sm fr-badge--error fr-badge--no-icon fr-ml-1w">
      {formatNumber(open)}
      <span className="fr-sr-only"> à traiter</span>
    </span>
  );
}

// Les rubriques, dans une pastille blanche posée sur le bandeau.
function AdminNav({ current }: { current: AdminSection }) {
  return (
    <nav
      aria-label="Administration"
      className="inline-flex rounded bg-[var(--background-default-grey)] p-1 shadow-[0_4px_8px_rgba(0,0,18,0.12)] [&_.fr-btn]:mb-0 [&_li]:mb-0"
    >
      <ul className="fr-btns-group fr-btns-group--inline fr-btns-group--icon-left m-0">
        {SECTIONS.map(({ href, label, icon }) => (
          <li key={href}>
            <Button
              iconId={icon}
              priority={href === current ? "primary" : "tertiary no outline"}
              linkProps={{
                href,
                "aria-current": href === current ? "page" : undefined,
              }}
            >
              {label}
              {href === "/admin/signalements" && (
                <Suspense fallback={null}>
                  <OpenReportsBadge />
                </Suspense>
              )}
            </Button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

// Le bandeau de l'accueil du site, repris en tête de chaque page de
// l'administration. `overlap` laisse la place aux cartes qui le chevauchent.
export function AdminHero({
  title,
  lead,
  current,
  overlap = false,
}: {
  title: ReactNode;
  lead: string;
  current: AdminSection;
  overlap?: boolean;
}) {
  return (
    <section className="relative bg-[linear-gradient(240deg,var(--brown-opera-925-125)_26%,var(--brown-opera-950-100)_83%)]">
      <QuotesBackdrop variant="hero" />
      <div
        className={`fr-container fr-pt-6w relative ${overlap ? "pb-[5.5rem]" : "fr-pb-6w"}`}
      >
        <div className="fr-grid-row fr-grid-row--middle fr-grid-row--gutters fr-mb-1w">
          <div className="fr-col-12 fr-col-md-8">
            <h1 className="fr-mb-1w">{title}</h1>
            <p className="fr-text--lg fr-mb-0">{lead}</p>
          </div>
          <div className="fr-col-12 fr-col-md-4">
            <Suspense fallback={null}>
              <AdminUser />
            </Suspense>
          </div>
        </div>
        <AdminNav current={current} />
      </div>
    </section>
  );
}
