"use client";

import { useState } from "react";
import type { DebateFilters } from "@/lib/debate-search/debate-filters";
import { isKnownWord } from "@/lib/page-search/known-word";
import type { SelectedPlace } from "@/lib/page-search/place-label";
import type { SearchSource } from "@/lib/page-search/search-source";
import { DebateFilterFields } from "./debate-filter-fields";
import { KeywordField } from "./keyword-field";
import { PlaceField } from "./place-field";
import { SourceField } from "./source-field";
import { SubmitButton } from "./submit-button";
import { useFormActions } from "./use-form-actions";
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
  initialFilters?: DebateFilters;
  // `?exact=1` : le mot-clé affiché est cherché tel quel, sans correction.
  initialExact?: boolean;
}

interface FieldValues {
  place: SelectedPlace | null;
  placeText: string;
  keyword: string;
  chosenWord: string | null;
  exact: boolean;
  source: SearchSource;
  filters: DebateFilters;
}

// Les mots proposés pour la saisie, et le nombre de résultats annoncé par le
// bouton : ceux du mot-clé quand c'est un mot entier, sinon ceux du lieu.
function useSuggestionsAndCount({
  place,
  placeText,
  keyword,
  chosenWord,
  exact,
  source,
  filters,
}: FieldValues) {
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
    filters,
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

// Le formulaire porte-t-il une recherche déjà lancée (page de résultats) ?
function hasSearch(
  place: SelectedPlace | null,
  placeText: string,
  keyword: string,
): boolean {
  return place !== null || placeText !== "" || keyword !== "";
}

// L'état du formulaire : ses valeurs, ses gestes, les mots proposés et le
// nombre annoncé par le bouton.
function useSearchFields({
  initialPlace,
  initialPlaceText,
  initialKeyword,
  initialSource,
  initialFilters = {},
  initialExact = false,
}: PlaceKeywordFieldsProps) {
  const placeField = usePlace(initialPlace, initialPlaceText);
  const { place, placeText, onTextChange } = placeField;
  const [keyword, setKeyword] = useState(initialKeyword);
  const actions = useFormActions({
    searched: hasSearch(initialPlace, initialPlaceText, initialKeyword),
    placeText,
    keyword,
    onTextChange,
    setKeyword,
    initialSource,
    initialFilters,
  });
  // Changer de lieu ou de source garde la recherche exacte ; saisir un autre
  // mot-clé l'abandonne. Sans JavaScript, rien ne suit la saisie : le champ
  // caché n'existe pas, et la recherche repart avec la correction.
  const exact = useHydrated() && initialExact && keyword === initialKeyword;
  const { chosenWord, source, filters } = actions;
  const values = { place, placeText, keyword, chosenWord, exact };
  return {
    ...placeField,
    ...actions,
    ...useSuggestionsAndCount({ ...values, source, filters }),
    keyword,
    setKeyword,
    exact,
  };
}

// Les champs lieu, mot-clé et source, ceux du Grand Débat quand il est la
// source, et le bouton, qui annonce le nombre de résultats à voir. Sur grand
// écran, les champs du Grand Débat et le bouton prennent une seconde ligne.
export function PlaceKeywordFields(props: PlaceKeywordFieldsProps) {
  const { id, initialSource } = props;
  const { box, source, ...fields } = useSearchFields(props);
  return (
    <>
      <div className="xl:min-w-60 xl:flex-1">
        <PlaceField
          id={`${id}-place`}
          text={fields.placeText}
          selection={fields.place}
          onTextChange={fields.onTextChange}
          onSelect={fields.onSelect}
          onClear={fields.clearPlace}
          source={source}
        />
      </div>
      <div ref={box} className="xl:w-64">
        <KeywordField
          id={`${id}-keyword`}
          value={fields.keyword}
          suggestions={fields.words}
          source={source}
          onChange={fields.setKeyword}
          onChoose={fields.chooseWord}
          onClear={fields.clearKeyword}
        />
      </div>
      {/* Sur tablette, un thème sur deux lignes grandit son voisin : les
          étiquettes restent alignées en haut. */}
      <div className="md:self-start xl:w-62 xl:self-auto">
        <SourceField
          id={`${id}-source`}
          initialSource={initialSource}
          onChange={fields.changeSource}
        />
      </div>
      {fields.exact && <input type="hidden" name="exact" value="1" />}
      <div
        className={
          source === "debate"
            ? "contents xl:flex xl:w-full xl:items-end xl:gap-4"
            : "contents"
        }
      >
        <DebateFilterFields
          id={id}
          source={source}
          filters={fields.filters}
          onChange={fields.changeFilters}
        />
        <SubmitButton count={fields.count} source={source} />
      </div>
    </>
  );
}
