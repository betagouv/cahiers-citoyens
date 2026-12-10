import { fr } from "@codegouvfr/react-dsfr";

// Les comptes d'une suggestion, à droite, un par ligne : côte à côte, pages
// et contributions débordent de la liste. Les virgules ne sont lues qu'à voix
// haute. Sans compte, `emptyLabel` en gris (« À venir »).
export function CountLabels({
  labels,
  emptyLabel,
}: {
  labels: readonly string[];
  emptyLabel?: string;
}) {
  const className = `${fr.cx("fr-text--xs", "fr-mb-0")} flex shrink-0 flex-col items-end text-right`;
  if (labels.length === 0) {
    return emptyLabel === undefined ? null : (
      <span
        className={`${className} whitespace-nowrap text-[var(--text-mention-grey)]`}
      >
        <span className={fr.cx("fr-sr-only")}>, </span>
        {emptyLabel}
      </span>
    );
  }
  return (
    <span className={`${className} font-bold`}>
      {labels.map((label) => (
        <span key={label} className="whitespace-nowrap">
          <span className={fr.cx("fr-sr-only")}>, </span>
          {label}
        </span>
      ))}
    </span>
  );
}
