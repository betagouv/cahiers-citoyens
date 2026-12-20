import Link from "next/link";
import type { ReactNode } from "react";
import { fr } from "@codegouvfr/react-dsfr";
import type { Crumb } from "@/lib/page-search/result-crumbs";

// Le pied d'une carte de résultat : d'où vient le texte, du département à la
// page ou à la contribution (le dernier maillon en gras), puis les actions.
export function ResultFooter({
  crumbs,
  current,
  children,
}: {
  crumbs: readonly Crumb[];
  current: string;
  children?: ReactNode;
}) {
  return (
    <footer className="flex items-center justify-between gap-4 border-t border-[var(--border-default-grey)] px-4 py-4 md:px-6">
      <p className="fr-text--xs fr-mb-0 flex flex-wrap items-center gap-1">
        {crumbs.map(({ label, href }) => (
          <span key={label} className="flex items-center gap-1">
            {href === undefined ? (
              <span className="text-[var(--text-mention-grey)]">{label}</span>
            ) : (
              <Link href={href} className="text-[var(--text-mention-grey)]">
                {label}
              </Link>
            )}
            <span
              aria-hidden="true"
              className={`${fr.cx("fr-icon-arrow-right-s-line", "fr-icon--sm")} text-[var(--text-mention-grey)]`}
            />
          </span>
        ))}
        <strong className="text-[var(--text-default-grey)]">{current}</strong>
      </p>
      {children}
    </footer>
  );
}
