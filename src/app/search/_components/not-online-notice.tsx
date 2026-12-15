import Link from "next/link";
import { fr } from "@codegouvfr/react-dsfr";
import { PUBLISHED_SHARE_PERCENT } from "@/lib/publication-progress";

// Le lieu n'a aucune page publiée : rien n'est encore en ligne, ce qui ne veut
// pas dire que rien n'y a été écrit. À ne pas montrer pour un mot absent.
export function NotOnlineNotice() {
  return (
    <p>
      Les cahiers de ce territoire ne sont pas encore en ligne. Aujourd’hui,
      environ {PUBLISHED_SHARE_PERCENT}&nbsp;% du corpus est publié.{" "}
      <Link className={fr.cx("fr-link")} href="/publication">
        En savoir plus
        <span className={fr.cx("fr-sr-only")}>
          {" "}
          sur la publication des cahiers
        </span>
      </Link>
    </p>
  );
}
