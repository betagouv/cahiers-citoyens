import Image from "next/image";
import { fr } from "@codegouvfr/react-dsfr";
import type { ReaderPage } from "@/lib/page-search/reader-pages";
import { originalPageModalId } from "./modal-ids";

const BUTTON = `${fr.cx("fr-btn", "fr-btn--tertiary", "fr-btn--icon-left", "fr-icon-eye-line")} absolute right-2 bottom-2 bg-[var(--background-default-grey)]`;

// La page numérisée en vignette (`src`), à côté de sa transcription, et
// « Voir l’original ». Une fois le DSFR lancé, le bouton ouvre la modale
// « Originale et transcription » ; sans JavaScript, le lien mène à l'image
// (`globals.css`). Les deux sont dans le HTML du serveur : le DSFR rend le
// focus au premier bouton de la modale qu'il trouve dans la page.
export function PageThumbnail({
  page,
  src,
}: {
  page: ReaderPage;
  src: string;
}) {
  return (
    <div className="relative w-64 max-w-full shrink-0 self-center border border-[var(--border-default-grey)] md:sticky md:top-6 md:self-start">
      <Image
        src={src}
        alt={`Image numérisée de la page ${page.number}`}
        width={page.width}
        height={page.height}
        sizes="256px"
        fetchPriority="high"
        unoptimized
        className="block h-auto w-full"
      />
      <a href={src} className={`${BUTTON} without-js`}>
        Voir l’original
      </a>
      <button
        type="button"
        aria-controls={originalPageModalId({
          notebookId: page.notebookId,
          page: page.number,
        })}
        data-fr-opened={false}
        className={`${BUTTON} with-js`}
      >
        Voir l’original
      </button>
    </div>
  );
}
