"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { isKnownWord } from "@/lib/page-search/known-word";
import type { SelectedPlace } from "@/lib/page-search/place-label";
import type { SearchSource } from "@/lib/page-search/search-source";
import { KeywordField } from "./keyword-field";
import { PlaceField } from "./place-field";
import { SourceField } from "./source-field";
import { SubmitButton } from "./submit-button";
import { useHydrated } from "./use-hydrated";
import { usePageCount } from "./use-page-count";
import { useWordSuggestions } from "./use-word-suggestions";

interface PlaceKeywordFieldsProps {
  id: string;
  initialPlace: SelectedPlace | null;
  // Texte du champ « Lieu » quand aucun lieu n'a été reconnu.
  initialPlaceText: string;
  initialKeyword: string;
  initialSource: SearchSource;
  // `?exact=1` : le mot-clé affiché est cherché tel quel, sans correction.
  initialExact?: boolean;
}

// Les champs lieu, mot-clé et source, et le bouton, qui annonce le nombre de pages à voir : celles
// du mot-clé quand c'est un mot entier des pages, sinon celles du lieu.
interface FieldValues {
  place: SelectedPlace | null;
  placeText: string;
  keyword: string;
  chosenWord: string | null;
  exact: boolean;
}

// Les mots proposés pour la saisie, et le nombre de résultats annoncé par le
// bouton : ceux du mot-clé quand c'est un mot entier, sinon ceux du lieu.
function useSuggestionsAndCount(
  { place, placeText, keyword, chosenWord, exact }: FieldValues,
  source: SearchSource,
) {
  const words = useWordSuggestions(keyword, place?.code, source);
  const knownWord = isKnownWord(
    keyword,
    chosenWord,
    words.loading ? undefined : words.data,
  );
  const count = usePageCount(
    place,
    placeText,
    knownWord ? keyword : "",
    source,
    exact,
  );
  return { words, count };
}

// Le lieu choisi et le texte du champ « Lieu » : taper efface le choix.
function usePlace(initialPlace: SelectedPlace | null, initialText: string) {
  const [place, setPlace] = useState(initialPlace);
  const [placeText, setPlaceText] = useState(
    initialPlace?.label ?? initialText,
  );
  return {
    place,
    placeText,
    onTextChange(text: string) {
      setPlaceText(text);
      setPlace(null);
    },
    onSelect(selected: SelectedPlace) {
      setPlace(selected);
      setPlaceText(selected.label);
    },
  };
}

interface FormState {
  // Une recherche est affichée : vider un champ la relance.
  searched: boolean;
  placeText: string;
  keyword: string;
  onTextChange: (text: string) => void;
  setKeyword: (keyword: string) => void;
  initialSource: SearchSource;
}

// Les gestes qui relancent la recherche : choisir un mot, changer de source
// (dès qu'un lieu ou un mot-clé est saisi) et, sur une page de résultats,
// vider un champ. Le changement est appliqué avant l'envoi : les champs
// cachés portent déjà la nouvelle valeur quand `requestSubmit` les lit.
// `box` est un élément du formulaire, pour le retrouver.
function useFormActions(state: FormState) {
  const box = useRef<HTMLDivElement>(null);
  const [source, setSource] = useState(state.initialSource);
  const [chosenWord, setChosenWord] = useState<string | null>(null);
  function applyAndRelaunchIf(relaunch: boolean, apply: () => void) {
    if (!relaunch) return apply();
    flushSync(apply);
    box.current?.closest("form")?.requestSubmit();
  }
  return {
    box,
    source,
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
      const typed = `${state.placeText}${state.keyword}`.trim() !== "";
      applyAndRelaunchIf(typed, () => setSource(next));
    },
  };
}

// Le formulaire porte-t-il une recherche déjà lancée (page de résultats) ?
function hasSearch(
  place: SelectedPlace | null,
  placeText: string,
  keyword: string,
): boolean {
  return place !== null || placeText !== "" || keyword !== "";
}

export function PlaceKeywordFields({
  id,
  initialPlace,
  initialPlaceText,
  initialKeyword,
  initialSource,
  initialExact = false,
}: PlaceKeywordFieldsProps) {
  const { place, placeText, onTextChange, onSelect } = usePlace(
    initialPlace,
    initialPlaceText,
  );
  const [keyword, setKeyword] = useState(initialKeyword);
  const { box, source, chosenWord, ...actions } = useFormActions({
    searched: hasSearch(initialPlace, initialPlaceText, initialKeyword),
    placeText,
    keyword,
    onTextChange,
    setKeyword,
    initialSource,
  });
  // Changer de lieu ou de source garde la recherche exacte ; saisir un autre
  // mot-clé l'abandonne. Sans JavaScript, rien ne suit la saisie : le champ
  // caché n'existe pas, et la recherche repart avec la correction.
  const exact = useHydrated() && initialExact && keyword === initialKeyword;
  const values = { place, placeText, keyword, chosenWord, exact };
  const { words, count } = useSuggestionsAndCount(values, source);
  return (
    <>
      <div className="xl:min-w-60 xl:flex-1">
        <PlaceField
          id={`${id}-place`}
          text={placeText}
          selection={place}
          onTextChange={onTextChange}
          onSelect={onSelect}
          onClear={actions.clearPlace}
          source={source}
        />
      </div>
      <div ref={box} className="xl:w-64">
        <KeywordField
          id={`${id}-keyword`}
          value={keyword}
          suggestions={words}
          source={source}
          onChange={setKeyword}
          onChoose={actions.chooseWord}
          onClear={actions.clearKeyword}
        />
      </div>
      <div className="xl:w-62">
        <SourceField
          id={`${id}-source`}
          initialSource={initialSource}
          onChange={actions.changeSource}
        />
      </div>
      {exact && <input type="hidden" name="exact" value="1" />}
      <SubmitButton count={count} source={source} />
    </>
  );
}
