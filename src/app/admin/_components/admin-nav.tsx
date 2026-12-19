import { Button } from "@codegouvfr/react-dsfr/Button";

const SECTIONS = [
  ["/admin", "Tableau de bord"],
  ["/admin/recherches", "Recherches"],
] as const;

export type AdminSection = (typeof SECTIONS)[number][0];

export function AdminNav({ current }: { current: AdminSection }) {
  return (
    <nav aria-label="Administration" className="fr-mb-4w">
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
