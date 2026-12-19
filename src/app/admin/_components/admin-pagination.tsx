import { Pagination } from "@codegouvfr/react-dsfr/Pagination";

// Rien quand tout tient sur une page.
export function AdminPagination({
  count,
  current,
  href,
}: {
  count: number;
  current: number;
  href: (page: number) => string;
}) {
  if (count <= 1) return null;
  return (
    <Pagination
      className="fr-mt-2w"
      count={count}
      defaultPage={current}
      showFirstLast
      getPageLinkProps={(page) => ({ href: href(page) })}
    />
  );
}
