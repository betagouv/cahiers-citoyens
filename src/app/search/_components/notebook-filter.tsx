import Link from "next/link";
import { fr } from "@codegouvfr/react-dsfr";

export interface NotebookFilterItem {
  label: string;
  href: string;
  current: boolean;
}

// Les cahiers d'une commune en tags DSFR : des liens, pour filtrer sans
// JavaScript. Le cahier affiché porte `aria-current`, que `globals.css`
// dessine comme un tag sélectionné.
export function NotebookFilter({
  items,
}: {
  items: readonly NotebookFilterItem[];
}) {
  return (
    <nav aria-label="Filtrer par cahier">
      <ul className={`${fr.cx("fr-tags-group")} notebook-filter`}>
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              className={fr.cx("fr-tag")}
              aria-current={item.current ? "true" : undefined}
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
