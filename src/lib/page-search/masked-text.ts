export interface MaskedSegment {
  text: string;
  masked: boolean;
}

// Un passage occulté par Condorcet, remplacé dans la transcription par son
// type entre crochets : « [Nom 1] », « [Adresse 1] », « [Téléphone 1] ».
export const MASK = /\[[A-ZÀ-Ý][^[\]\n]{0,39}\]/g;

// Découpe une transcription en passages lus et passages masqués.
export function splitMasked(text: string): MaskedSegment[] {
  const segments: MaskedSegment[] = [];
  let start = 0;
  for (const match of text.matchAll(MASK)) {
    if (match.index > start) {
      segments.push({ text: text.slice(start, match.index), masked: false });
    }
    segments.push({ text: match[0], masked: true });
    start = match.index + match[0].length;
  }
  if (start < text.length) {
    segments.push({ text: text.slice(start), masked: false });
  }
  return segments;
}

// Vrai quand la transcription a au moins un passage masqué.
export function hasMasked(text: string): boolean {
  return splitMasked(text).some(({ masked }) => masked);
}
