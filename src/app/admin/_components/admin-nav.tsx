import { Suspense } from "react";
import { Button } from "@codegouvfr/react-dsfr/Button";
import { currentAdmin } from "../current-admin";

const SECTIONS = [
  ["/admin", "Tableau de bord"],
  ["/admin/recherches", "Recherches"],
] as const;

export type AdminSection = (typeof SECTIONS)[number][0];

// L'adresse connectée et la déconnexion ; rien quand la page est ouverte.
async function AdminUser() {
  const admin = await currentAdmin();
  if (admin?.mode !== "proconnect") return null;
  return (
    <p className="fr-text--sm fr-mb-2w">
      Connecté avec {admin.handler} ·{" "}
      <a href="/auth/proconnect/deconnexion">Se déconnecter</a>
    </p>
  );
}

export function AdminNav({ current }: { current: AdminSection }) {
  return (
    <nav aria-label="Administration" className="fr-mb-4w">
      <Suspense fallback={null}>
        <AdminUser />
      </Suspense>
      <ul className="fr-btns-group fr-btns-group--inline fr-btns-group--sm">
        {SECTIONS.map(([href, label]) => (
          <li key={href}>
            <Button
              size="small"
              priority={href === current ? "primary" : "tertiary"}
              linkProps={{
                href,
                "aria-current": href === current ? "page" : undefined,
              }}
            >
              {label}
            </Button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
