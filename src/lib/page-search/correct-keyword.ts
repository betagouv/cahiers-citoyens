import { foldAccents } from "./fold-accents";
import { parseKeywordQuery, replaceWords } from "./keyword-query";
import { areOneEditApart } from "./one-edit-apart";
import { type SimilarWord, findSimilarWords } from "./similar-words";

// Règle réglée sur le vocabulaire des contributions (chiffres dans
// docs/search-by-place-and-keyword.md). Elle préfère laisser une faute que
// changer un mot rare mais juste : « lavoir » ne doit pas devenir « avoir ».
//
// Plus court, un mot a trop de voisins à une lettre près.
const MIN_WORD_LENGTH = 5;
// Le corpus contient aussi les fautes : la correction doit être au moins tant
// de fois plus fréquente que la saisie. Une saisie absente compte pour 1.
const MIN_FREQUENCY_RATIO = 500;

const LETTERS = /^[a-z]+$/;

interface Correction {
  word: string;
  wordCount: number;
  // Cumul des formes de la même racine proches de la saisie.
  count: number;
}

function byStem(candidates: readonly SimilarWord[]): Correction[] {
  const corrections = new Map<string, Correction>();
  for (const { stem, word, count } of candidates) {
    const known = corrections.get(stem);
    corrections.set(stem, {
      ...(known === undefined || count > known.wordCount
        ? { word, wordCount: count }
        : known),
      count: (known?.count ?? 0) + count,
    });
  }
  return [...corrections.values()];
}

// La forme la plus fréquente de la racine la plus fréquente, à une faute de
// frappe du mot saisi ; aucune si le mot saisi n'est pas assez rare à côté.
function bestCorrection(
  typed: string,
  similarWords: readonly SimilarWord[],
): string | undefined {
  const candidates = similarWords.filter(
    (candidate) =>
      candidate.typed === typed &&
      LETTERS.test(candidate.searchWord) &&
      areOneEditApart(typed, candidate.searchWord),
  );
  const [best] = byStem(candidates).sort((a, b) => b.count - a.count);
  if (best === undefined) return undefined;
  const typedCount = Math.max(candidates[0].typedCount, 1);
  return best.count >= MIN_FREQUENCY_RATIO * typedCount ? best.word : undefined;
}

// Le mot-clé, ses fautes de frappe corrigées : « educaton nationale » donne
// « éducation nationale ». `undefined` si rien n'est à corriger. Une
// expression entre guillemets reste exacte.
export async function correctKeyword(
  keyword: string,
): Promise<string | undefined> {
  const foldedByWord = new Map(
    parseKeywordQuery(keyword)
      .terms.filter(({ kind }) => kind === "word")
      .map(({ text }): [string, string] => [text, foldAccents(text)])
      .filter(
        ([, folded]) =>
          folded.length >= MIN_WORD_LENGTH && LETTERS.test(folded),
      ),
  );
  if (foldedByWord.size === 0) return undefined;
  const similarWords = await findSimilarWords([
    ...new Set(foldedByWord.values()),
  ]);
  const corrections = new Map<string, string>();
  for (const [word, folded] of foldedByWord) {
    const correction = bestCorrection(folded, similarWords);
    if (correction !== undefined) corrections.set(word, correction);
  }
  return corrections.size === 0
    ? undefined
    : replaceWords(keyword, corrections);
}
