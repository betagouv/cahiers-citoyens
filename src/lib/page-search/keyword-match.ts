import type { TextSegment } from "./highlight";

// Un mot au sens de l'analyseur de Postgres : une suite de lettres et de
// chiffres. Apostrophes, tirets, espaces et ponctuation séparent les mots.
const WORD = /[\p{L}\p{N}]+/gu;

// Découpe `text` en passages, mot de `words` ou non, casse ignorée. Seul un
// mot entier est surligné. `words` vient de `matchingWords` : les formes
// écrites que la recherche par mot-clé confond avec le mot-clé.
export function splitKeyword(
  text: string,
  words: ReadonlySet<string>,
): TextSegment[] {
  if (words.size === 0)
    return text === "" ? [] : [{ text, highlighted: false }];
  const segments: TextSegment[] = [];
  let start = 0;
  for (const match of text.matchAll(WORD)) {
    if (!words.has(match[0].toLowerCase())) continue;
    if (match.index > start) {
      segments.push({
        text: text.slice(start, match.index),
        highlighted: false,
      });
    }
    segments.push({ text: match[0], highlighted: true });
    start = match.index + match[0].length;
  }
  if (start < text.length) {
    segments.push({ text: text.slice(start), highlighted: false });
  }
  return segments;
}

// Le texte contient-il au moins un mot du mot-clé ?
export function containsAnyWord(
  text: string,
  words: ReadonlySet<string>,
): boolean {
  return splitKeyword(text, words).some((segment) => segment.highlighted);
}
