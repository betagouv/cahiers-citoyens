import Link from "next/link";
import { fr } from "@codegouvfr/react-dsfr";

// En tête des pages lues : ce sont des transcriptions de pages manuscrites.
export function ReadingNotice() {
  return (
    <p className="fr-text--sm fr-mb-2w flex items-start gap-2">
      <span
        aria-hidden="true"
        className={`${fr.cx("fr-icon-information-line", "fr-icon--sm")} flex h-6 shrink-0 items-center`}
      />
      <span>
        Vous lisez la transcription des pages manuscrites.{" "}
        <Link
          href="/understanding"
          className="text-[var(--text-action-high-blue-france)]"
        >
          Comprendre les cahiers
        </Link>
      </span>
    </p>
  );
}
