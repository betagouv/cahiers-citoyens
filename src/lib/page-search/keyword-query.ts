// Le mot-clé de la recherche par lieu et mot-clé, découpé en termes : chaque
// mot hors guillemets doit figurer dans le résultat, sous l'une de ses formes
// (« âgée » trouve « âgés »), et chaque passage entre guillemets y figure
// comme expression, ses mots à la suite.
export interface KeywordWord {
  kind: "word";
  text: string;
}

export interface KeywordPhrase {
  kind: "phrase";
  text: string;
}

export type KeywordTerm = KeywordWord | KeywordPhrase;

export interface KeywordQuery {
  terms: readonly KeywordTerm[];
}

// Mots vides retirés hors guillemets. `french_folded` n'écarte pas tous ces
// mots (« les » y donne 'le') : la liste est tenue ici. Les élisions
// (« l'école », « qu'il ») laissent leur lettre seule.
const STOP_WORDS: ReadonlySet<string> = new Set([
  "le",
  "la",
  "les",
  "l",
  "un",
  "une",
  "des",
  "de",
  "du",
  "d",
  "et",
  "ou",
  "à",
  "au",
  "aux",
  "en",
  "c",
  "j",
  "m",
  "n",
  "qu",
  "s",
  "t",
]);

// Un mot : lettres et chiffres, tirets internes compris (« peut-être »).
// Apostrophes, espaces et ponctuation séparent les mots.
const WORD = /[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*/gu;
const OPENING_QUOTE = /["“«]/;
const CLOSING_QUOTE = /["”»]/;
const WORD_CHARACTER = /[\p{L}\p{N}]/u;

function isStopWord(word: string): boolean {
  return STOP_WORDS.has(word.toLowerCase());
}

interface Segments {
  unquoted: string[];
  phrases: string[];
}

// Sépare la saisie en passages hors guillemets et entre guillemets. Un
// guillemet ouvert et jamais fermé fait du reste de la saisie l'expression.
function splitQuotes(input: string): Segments {
  const unquoted: string[] = [];
  const phrases: string[] = [];
  let rest = input;
  for (;;) {
    const open = OPENING_QUOTE.exec(rest);
    if (open === null) break;
    unquoted.push(rest.slice(0, open.index));
    const inside = rest.slice(open.index + 1);
    const close = CLOSING_QUOTE.exec(inside);
    phrases.push(close === null ? inside : inside.slice(0, close.index));
    rest = close === null ? "" : inside.slice(close.index + 1);
  }
  unquoted.push(rest);
  return { unquoted, phrases };
}

// Les mots hors guillemets, sans les mots vides. Une saisie faite de mots
// vides seuls les garde : elle cherche alors ces mots plutôt que rien.
function significant(words: readonly string[], hasPhrase: boolean): string[] {
  const kept = words.filter((word) => !isStopWord(word));
  return kept.length === 0 && !hasPhrase ? [...words] : kept;
}

export function parseKeywordQuery(input: string): KeywordQuery {
  const { unquoted, phrases } = splitQuotes(input);
  const phraseTerms = phrases
    .map((phrase) => phrase.trim().replace(/\s+/g, " "))
    .filter((phrase) => WORD_CHARACTER.test(phrase))
    .map((text): KeywordTerm => ({ kind: "phrase", text }));
  const words = unquoted.flatMap((segment) => segment.match(WORD) ?? []);
  const wordTerms = significant(words, phraseTerms.length > 0).map(
    (text): KeywordTerm => ({ kind: "word", text }),
  );
  return { terms: [...wordTerms, ...phraseTerms] };
}

// La saisie sans ses guillemets : chaque mot y redevient un terme.
export function withoutQuotes(input: string): string {
  return input
    .replace(/["“”«»]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Une saisie d'un seul mot, hors guillemets : la seule qui puisse être un début
// de mot.
export function isSingleWord({ terms }: KeywordQuery): boolean {
  return terms.length === 1 && terms[0].kind === "word";
}

// Les mots à surligner : ceux des termes, expressions comprises, sans les
// mots vides tant qu'il en reste d'autres.
export function highlightedWords({ terms }: KeywordQuery): string[] {
  const words = terms.flatMap(({ text }) =>
    Array.from(text.matchAll(WORD), ([word]) => word),
  );
  return significant(words, false);
}

// Les passages entre guillemets, découpés comme par `splitQuotes`, ou un mot.
const QUOTED_OR_WORD = new RegExp(
  `["“«][^"”»]*(?:["”»]|$)|${WORD.source}`,
  "gu",
);

// La saisie où chaque mot hors guillemets de `replacements` est remplacé, le
// reste inchangé : espaces, ponctuation, mots vides et expressions.
export function replaceWords(
  input: string,
  replacements: ReadonlyMap<string, string>,
): string {
  return input.replace(
    QUOTED_OR_WORD,
    (found) => replacements.get(found) ?? found,
  );
}
