import { splitKeyword } from "./keyword-match";
import { MASK } from "./masked-text";

// Une suite sans espace, un mot et la ponctuation qui lui est collée, où un
// passage masqué (« [Nom 1] ») compte d'un bloc.
const TOKEN = new RegExp(`(?:${MASK.source}|\\S)+`, "g");

// Mots gardés de part et d'autre d'un mot trouvé.
const CONTEXT = 12;
// Au-delà, l'extrait s'arrête au passage en cours.
const MAX_TOKENS = 60;

const ELLIPSIS = "[…]";

interface Span {
  start: number;
  end: number;
}

function hasWord(token: string, words: ReadonlySet<string>): boolean {
  return splitKeyword(token, words).some(({ highlighted }) => highlighted);
}

// Les passages autour des mots trouvés, fusionnés quand ils se touchent ; sans
// mot trouvé, le début du texte.
function excerptSpans(tokens: readonly string[], words: ReadonlySet<string>) {
  const spans: Span[] = [];
  let kept = 0;
  tokens.forEach((token, index) => {
    if (kept >= MAX_TOKENS || !hasWord(token, words)) return;
    const start = Math.max(0, index - CONTEXT);
    const end = Math.min(tokens.length, index + CONTEXT + 1);
    const last = spans.at(-1);
    if (last !== undefined && start <= last.end) {
      kept += end - last.end;
      last.end = end;
    } else {
      kept += end - start;
      spans.push({ start, end });
    }
  });
  return spans.length > 0
    ? spans
    : [{ start: 0, end: Math.min(tokens.length, 2 * CONTEXT) }];
}

// L'extrait d'un texte montré dans la liste compacte : quelques mots autour de
// chaque mot de `words`, les coupures marquées « […] ».
export function keywordExcerpt(
  text: string,
  words: ReadonlySet<string>,
): string {
  const tokens = text.match(TOKEN) ?? [];
  if (tokens.length === 0) return "";
  const spans = excerptSpans(tokens, words);
  const parts = spans.map(({ start, end }) =>
    tokens.slice(start, end).join(" "),
  );
  const head = spans[0].start > 0 ? `${ELLIPSIS} ` : "";
  const tail =
    spans[spans.length - 1].end < tokens.length ? ` ${ELLIPSIS}` : "";
  return `${head}${parts.join(` ${ELLIPSIS} `)}${tail}`;
}

// Combien de fois un mot de `words` apparaît dans le texte.
export function countOccurrences(
  text: string,
  words: ReadonlySet<string>,
): number {
  return splitKeyword(text, words).filter(({ highlighted }) => highlighted)
    .length;
}
