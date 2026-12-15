"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { DebateFilters } from "@/lib/debate-search/debate-filters";
import type { SearchSource } from "@/lib/page-search/search-source";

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

// Les gestes qui relancent la recherche : choisir un mot, changer de source,
// de thème ou de format (dès qu'un lieu ou un mot-clé est saisi) et, sur une
// page de résultats, vider un champ. Le changement est appliqué avant l'envoi :
// les champs cachés portent déjà la nouvelle valeur quand `requestSubmit` les
// lit. `box` est un élément du formulaire, pour le retrouver.
export function useFormActions(state: FormState) {
  const box = useRef<HTMLDivElement>(null);
  const [source, setSource] = useState(state.initialSource);
  const [filters, setFilters] = useState(state.initialFilters);
  const [chosenWord, setChosenWord] = useState<string | null>(null);
  const typed = `${state.placeText}${state.keyword}`.trim() !== "";
  function applyAndRelaunchIf(relaunch: boolean, apply: () => void) {
    if (!relaunch) return apply();
    flushSync(apply);
    box.current?.closest("form")?.requestSubmit();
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
      applyAndRelaunchIf(typed, () => setSource(next));
    },
    changeFilters(next: DebateFilters) {
      applyAndRelaunchIf(typed, () => setFilters(next));
    },
  };
}
