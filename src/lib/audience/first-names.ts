import { foldAccents } from "@/lib/page-search/fold-accents";

// Les prénoms assez fréquents dans le corpus pour passer le seuil de
// `safeKeyword`, sans accents, parmi environ 300 prénoms courants en France.
// Les autres sont déjà écartés comme mots rares. Absents exprès, car surtout
// mots ordinaires : « france », « juste », « marine », « noël », « victoire »…
const FREQUENT_FIRST_NAMES = new Set(
  (
    "agnes alain anne bernard bruno chantal charles claire claude constance " +
    "denis edouard emmanuel etienne francois jacques jean laurent louis marc " +
    "marie martin michel nicolas paul philippe pierre thomas zoe"
  ).split(" "),
);

// Un prénom suivi ou précédé d'un autre mot désigne peut-être quelqu'un :
// « marie martin ». Seul, il ne désigne personne.
export function mayNameSomeone(words: readonly string[]): boolean {
  return (
    words.length > 1 &&
    words.some((word) => FREQUENT_FIRST_NAMES.has(foldAccents(word)))
  );
}
