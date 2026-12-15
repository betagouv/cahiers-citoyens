import Link from "next/link";
import { Alert } from "@codegouvfr/react-dsfr/Alert";
import {
  type PageSearch,
  pageSearchHref,
} from "@/lib/page-search/search-params";

// Au-dessus des résultats d'un mot-clé corrigé : le mot cherché à la place de
// la saisie, et le lien pour chercher la saisie telle quelle, dans le même
// lieu et la même source, depuis la première page.
export function CorrectionNotice({
  search: { place, keyword, source, theme, format, display },
  correction,
}: {
  search: PageSearch;
  correction: string;
}) {
  return (
    <Alert
      severity="info"
      small
      className="fr-mb-3w"
      description={
        <>
          Résultats pour « <strong>{correction}</strong> ».{" "}
          <Link
            href={pageSearchHref({
              place,
              keyword,
              exact: true,
              source,
              theme,
              format,
              display,
            })}
          >
            Rechercher exactement « {keyword} » ?
          </Link>
        </>
      }
    />
  );
}
