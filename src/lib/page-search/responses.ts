import type { KeywordLine } from "../keyword-lines";
import type { PlaceSuggestion } from "./place-label";
import type { KeywordSuggestion } from "./keyword-suggestion";

// Réponses JSON des routes de suggestion, de compte et de lignes, relues côté navigateur :
// tout ce qui ne correspond pas au format attendu est écarté.

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isOptionalCount(value: unknown): boolean {
  return typeof value === "number" || value === undefined;
}

function hasPlaceKind(value: Record<string, unknown>): boolean {
  if (value.kind === "formerMunicipality") {
    return typeof value.currentName === "string";
  }
  return value.kind === "department" || value.kind === "municipality";
}

function isPlaceSuggestion(value: unknown): value is PlaceSuggestion {
  return (
    isRecord(value) &&
    hasPlaceKind(value) &&
    typeof value.code === "string" &&
    typeof value.name === "string" &&
    typeof value.departmentCode === "string" &&
    (typeof value.departmentName === "string" ||
      value.departmentName === null) &&
    typeof value.pageCount === "number" &&
    isOptionalCount(value.contributionCount) &&
    isOptionalCount(value.reportCount)
  );
}

function isKeywordSuggestion(value: unknown): value is KeywordSuggestion {
  return (
    isRecord(value) &&
    typeof value.word === "string" &&
    typeof value.pageCount === "number" &&
    isOptionalCount(value.contributionCount) &&
    isOptionalCount(value.reportCount)
  );
}

function isKeywordLine(value: unknown): value is KeywordLine {
  return (
    isRecord(value) &&
    typeof value.page === "number" &&
    typeof value.points === "string"
  );
}

function arrayAt(json: unknown, key: string): unknown[] {
  if (!isRecord(json)) return [];
  const value = json[key];
  return Array.isArray(value) ? value : [];
}

function suggestionsOf(json: unknown): unknown[] {
  return arrayAt(json, "suggestions");
}

// Une réponse d'avant les contributions ou les comptes rendus, encore en
// cache après un déploiement, en compte 0 au lieu de vider la liste.
export function parsePlaceSuggestions(json: unknown): PlaceSuggestion[] {
  return suggestionsOf(json)
    .filter(isPlaceSuggestion)
    .map((place) => ({
      ...place,
      contributionCount: place.contributionCount ?? 0,
      reportCount: place.reportCount ?? 0,
    }));
}

// Même tolérance que pour les lieux : une réponse en cache d'avant les
// contributions en compte 0.
export function parseWordSuggestions(json: unknown): KeywordSuggestion[] {
  return suggestionsOf(json)
    .filter(isKeywordSuggestion)
    .map((word) => ({
      ...word,
      contributionCount: word.contributionCount ?? 0,
      reportCount: word.reportCount ?? 0,
    }));
}

// Les résultats d'une recherche, part par part : pages des cahiers,
// contributions en ligne et comptes rendus de réunions locales.
export interface ResultCounts {
  pageCount: number;
  contributionCount: number;
  reportCount: number;
}

export function parsePageCount(json: unknown): ResultCounts | undefined {
  return isRecord(json) &&
    typeof json.pageCount === "number" &&
    typeof json.contributionCount === "number" &&
    typeof json.reportCount === "number"
    ? {
        pageCount: json.pageCount,
        contributionCount: json.contributionCount,
        reportCount: json.reportCount,
      }
    : undefined;
}

// Les contours de `/notebooks/<id>/lines`, regroupés par numéro de page.
export function parseKeywordLines(
  json: unknown,
): ReadonlyMap<number, readonly string[]> {
  const byPage = new Map<number, string[]>();
  for (const { page, points } of arrayAt(json, "lines").filter(isKeywordLine)) {
    byPage.set(page, [...(byPage.get(page) ?? []), points]);
  }
  return byPage;
}
