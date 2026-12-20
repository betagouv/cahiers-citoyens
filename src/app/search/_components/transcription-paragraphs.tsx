import { TranscriptionText } from "./transcription-text";

// La transcription d'une page, un paragraphe par bloc de lignes, dans la carte
// comme dans la modale de lecture. `className` règle l'espacement.
export function TranscriptionParagraphs({
  text,
  words,
  className,
}: {
  text: string;
  words: ReadonlySet<string>;
  className: string;
}) {
  if (text === "") {
    return (
      <p className="fr-mb-0 text-[var(--text-mention-grey)]">
        Aucun texte transcrit sur cette page.
      </p>
    );
  }
  return (
    <div className={className}>
      {text.split(/\n\s*\n/).map((paragraph, index) => (
        <p key={index} className="fr-mb-0 whitespace-pre-line">
          <TranscriptionText text={paragraph.trim()} words={words} />
        </p>
      ))}
    </div>
  );
}
