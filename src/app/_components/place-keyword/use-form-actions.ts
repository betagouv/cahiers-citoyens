"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  type DebateFilters,
  hasDebateFilters,
} from "@/lib/debate-search/debate-filters";
import type { SearchSource } from "@/lib/page-search/search-source";
import { keepFocus, useKeptFocus } from "./kept-focus";

interface FormState {
  // Une recherche est affichée : vider un champ la relance.
  searched: boolean;
  placeText: string;
  keyword: string;
  onTextChange: (text: string) => void;
  setKeyword: (keyword: string) => void;
  initialSource: SearchSource;
  initialFilters: DebateFilters;
}

// Les gestes qui relancent la recherche : choisir un mot, choisir un thème ou
// un format, changer de source (dès qu'il y a un critère) et, sur une page de
// résultats, vider un champ. Le changement est appliqué avant l'envoi :
// les champs cachés portent déjà la nouvelle valeur quand `requestSubmit` les
// lit. `box` est un élément du formulaire, pour le retrouver.
export function useFormActions(state: FormState) {
  const box = useRef<HTMLDivElement>(null);
  const [source, setSource] = useState(state.initialSource);
  const [filters, setFilters] = useState(state.initialFilters);
  const [chosenWord, setChosenWord] = useState<string | null>(null);
  useKeptFocus(box);
  const typed = `${state.placeText}${state.keyword}`.trim() !== "";
  function applyAndRelaunchIf(relaunch: boolean, apply: () => void) {
    if (!relaunch) return apply();
    flushSync(apply);
    box.current?.closest("form")?.requestSubmit();
  }
  // Une nouvelle valeur change toujours l'URL : le formulaire est recréé, et
  // reprend le focus au même champ.
  function changeList(relaunch: boolean, apply: () => void) {
    if (relaunch) keepFocus();
    applyAndRelaunchIf(relaunch, apply);
  }
  return {
    box,
    source,
    filters,
    chosenWord,
    clearPlace() {
      applyAndRelaunchIf(state.searched, () => state.onTextChange(""));
    },
    clearKeyword() {
      applyAndRelaunchIf(state.searched, () => state.setKeyword(""));
    },
    chooseWord(word: string) {
      applyAndRelaunchIf(true, () => {
        state.setKeyword(word);
        setChosenWord(word);
      });
    },
    changeSource(next: SearchSource) {
      changeList(typed || hasDebateFilters(filters), () => setSource(next));
    },
    changeFilters(next: DebateFilters) {
      const filtered = hasDebateFilters(filters) || hasDebateFilters(next);
      changeList(typed || filtered, () => setFilters(next));
    },
  };
}
