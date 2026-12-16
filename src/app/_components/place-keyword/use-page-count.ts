"use client";

import {
  type DebateFilters,
  debateFilterParams,
  hasDebateFilters,
} from "@/lib/debate-search/debate-filters";
import { parseKeyword } from "@/lib/page-search/keyword";
import type { SelectedPlace } from "@/lib/page-search/place-label";
import { parsePageCount } from "@/lib/page-search/responses";
import type { SearchSource } from "@/lib/page-search/search-source";
import type { PageCountState } from "@/lib/page-search/submit-label";
import { useDebouncedJson } from "./use-debounced-json";

function countUrl(
  place: SelectedPlace | null,
  placeText: string,
  keyword: string,
  source: SearchSource,
  exact: boolean,
  filters: DebateFilters,
): string | null {
  const placeIsSettled = place !== null || placeText.trim() === "";
  if (!placeIsSettled) return null;
  // Les pages d'un lieu seul sont connues par sa suggestion.
  if (keyword === "" && source === "notebooks") return null;
  const filtered = source === "debate" && hasDebateFilters(filters);
  if (keyword === "" && place === null && !filtered) return null;
  const params = new URLSearchParams();
  if (keyword !== "") params.set("q", keyword);
  if (place !== null) params.set("place", place.code);
  if (keyword !== "" && exact) params.set("exact", "1");
  if (source !== "all") params.set("source", source);
  if (source === "debate") {
    for (const [name, value] of debateFilterParams(filters)) {
      params.set(name, value);
    }
  }
  return `/api/pages/count?${params}`;
}

// Les résultats que montrera le formulaire. Un lieu seul : ses pages, connues
// depuis la suggestion choisie, et ses contributions, comptées par
// `/api/pages/count`. Un mot entier (`keyword`, vide pour un début de mot) :
// compté par la même route, dans le lieu choisi ou dans toute la France. Un
// lieu saisi mais pas choisi : inconnu, la page de résultats l'interprétera.
export function usePageCount(
  place: SelectedPlace | null,
  placeText: string,
  keyword: string,
  source: SearchSource = "notebooks",
  exact = false,
  filters: DebateFilters = {},
): PageCountState {
  const typedKeyword = parseKeyword(keyword);
  const url = countUrl(place, placeText, typedKeyword, source, exact, filters);
  const { data, loading } = useDebouncedJson(url, parsePageCount);
  if (url === null) {
    return place === null || typedKeyword !== ""
      ? { status: "unknown" }
      : { status: "known", pageCount: place.pageCount, contributionCount: 0 };
  }
  if (loading) return { status: "loading" };
  return data === undefined
    ? { status: "unknown" }
    : { status: "known", ...data };
}
