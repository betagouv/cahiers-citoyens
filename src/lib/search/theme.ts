import { parsePageNumber } from "@/lib/page-number";
import { parseQuestion } from "./search";

export const MAX_THEME_WORDS = 30;
export const MAX_THEME_WORD_LENGTH = 40;

const WORD_CHARACTER = /[\p{L}\p{N}]/u;

// Les mots d'un thème : `include` élargit la liste des pages, un seul mot
// d'`exclude` présent sur une page la retire.
export interface Theme {
  include: readonly string[];
  exclude: readonly string[];
}

export type RequestIntent =
  { kind: "question" } | { kind: "theme"; theme: Theme };

// Le mode thème tel que l'URL le décrit ; `question` préremplit la barre.
export interface ThemeSearch {
  theme: Theme;
  pageIndex: number;
  question: string;
}

type SearchParams = Record<string, string | string[] | undefined>;

// Minuscules, espaces normalisés, sans doublon ; une saisie « a, b » donne
// deux mots. Ce qui n'est pas une chaîne avec une lettre ou un chiffre sort.
export function normalizeWords(raw: readonly unknown[]): string[] {
  const words = raw
    .filter((value) => typeof value === "string")
    .flatMap((value) => value.split(","))
    .map((value) => value.replace(/\s+/g, " ").trim().toLocaleLowerCase("fr"))
    .filter(
      (word) =>
        WORD_CHARACTER.test(word) && word.length <= MAX_THEME_WORD_LENGTH,
    );
  return [...new Set(words)].slice(0, MAX_THEME_WORDS);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function wordList(value: unknown): string[] {
  return Array.isArray(value) ? normalizeWords(value) : [];
}

// Réponse JSON du chat Albert, `{"mode", "include", "exclude"}`. Tout ce qui
// n'est pas un thème exploitable reste une question : la recherche actuelle.
export function parseIntent(raw: unknown): RequestIntent {
  if (!isObject(raw) || raw.mode !== "theme") return { kind: "question" };
  const include = wordList(raw.include);
  if (include.length === 0) return { kind: "question" };
  return { kind: "theme", theme: { include, exclude: wordList(raw.exclude) } };
}

function values(raw: string | string[] | undefined): string[] {
  if (raw === undefined) return [];
  return Array.isArray(raw) ? raw : [raw];
}

// `?in=` présent, même vide, choisit le mode thème : retirer le dernier mot
// cherché ne doit pas relancer l'aiguillage par Albert.
export function parseThemeParams(
  params: SearchParams,
): ThemeSearch | undefined {
  if (params.in === undefined) return undefined;
  return {
    theme: {
      include: normalizeWords(values(params.in)),
      exclude: normalizeWords(values(params.out)),
    },
    pageIndex: parsePageNumber(params.page),
    question: parseQuestion(params.q),
  };
}

export function themeHref(
  theme: Theme,
  pageIndex: number,
  question = "",
): string {
  const params = new URLSearchParams();
  if (theme.include.length === 0) params.append("in", "");
  for (const word of theme.include) params.append("in", word);
  for (const word of theme.exclude) params.append("out", word);
  if (question !== "") params.set("q", question);
  if (pageIndex > 1) params.set("page", String(pageIndex));
  return `/search?${params}`;
}
