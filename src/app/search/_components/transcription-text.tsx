import { HighlightedText } from "@/app/_components/highlighted-text";
import { splitKeyword } from "@/lib/page-search/keyword-match";
import { splitMasked } from "@/lib/page-search/masked-text";

// Une transcription : le mot cherché surligné, les passages masqués
// (« [Nom 1] ») en gris mention, pour qu'on ne les lise pas comme du texte
// écrit par l'auteur.
export function TranscriptionText({
  text,
  words,
}: {
  text: string;
  words: ReadonlySet<string>;
}) {
  return splitMasked(text).map((segment, index) =>
    segment.masked ? (
      <span key={index} className="font-medium text-[var(--text-mention-grey)]">
        {segment.text}
      </span>
    ) : (
      <HighlightedText
        key={index}
        segments={splitKeyword(segment.text, words)}
      />
    ),
  );
}
