import Link from "next/link";
import { fr } from "@codegouvfr/react-dsfr";
import type { ActiveFilter } from "@/lib/page-search/active-filters";
import { pageSearchHref } from "@/lib/page-search/search-params";

// Les critères de la recherche, en tags à croix : chacun est un lien vers la
// même recherche sans lui, utilisable sans JavaScript.
export function ActiveFilters({
  filters,
}: {
  filters: readonly ActiveFilter[];
}) {
  if (filters.length === 0) return null;
  return (
    <div className="fr-mb-2w">
      <p id="active-filters-title" className="fr-mb-1w">
        Filtres actifs :
      </p>
      <ul
        aria-labelledby="active-filters-title"
        className={fr.cx("fr-tags-group")}
      >
        {filters.map(({ name, value, remaining }) => (
          <li key={name} className="max-w-full">
            <Link
              href={pageSearchHref(remaining)}
              className={`${fr.cx("fr-tag", "fr-tag--sm", "fr-tag--dismiss")} max-w-full`}
              aria-label={`Retirer le filtre ${name} : ${value}`}
            >
              <span className="min-w-0 break-words">{value}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
