import Image from "next/image";
import { fr } from "@codegouvfr/react-dsfr";

// La page numérisée en vignette, à côté de sa transcription, et le lien vers
// l'image en grand.
export function PageThumbnail({
  src,
  number,
  width,
  height,
}: {
  src: string;
  number: number;
  width: number;
  height: number;
}) {
  return (
    <div className="relative w-64 max-w-full shrink-0 self-center border border-[var(--border-default-grey)] md:sticky md:top-6 md:self-start">
      <Image
        src={src}
        alt={`Image numérisée de la page ${number}`}
        width={width}
        height={height}
        sizes="256px"
        fetchPriority="high"
        unoptimized
        className="block h-auto w-full"
      />
      <a
        href={src}
        className={`${fr.cx("fr-btn", "fr-btn--tertiary", "fr-btn--sm", "fr-btn--icon-left", "fr-icon-eye-line")} absolute right-2 bottom-2 bg-[var(--background-default-grey)]`}
      >
        Voir l’original
      </a>
    </div>
  );
}
