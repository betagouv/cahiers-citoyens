"use client";

import { fr } from "@codegouvfr/react-dsfr";
import { foldAccents } from "@/lib/page-search/fold-accents";
import { MAX_KEYWORD_LENGTH } from "@/lib/page-search/keyword";
import {
  type KeywordSuggestion,
  NO_WORD_TEXT,
  SOURCE_CORPUS,
  keywordCountLabels,
} from "@/lib/page-search/keyword-suggestion";
import type { SearchSource } from "@/lib/page-search/search-source";
import { Combobox } from "./combobox";
import { CountLabels } from "./count-labels";
import { HelpBox } from "./help-box";
import { HighlightedPrefix } from "./highlighted-prefix";
import type { WordSuggestions } from "./use-word-suggestions";

interface KeywordFieldProps {
  id: string;
  value: string;
  // Mots des pages du lieu choisi qui commencent par la saisie.
  suggestions: WordSuggestions;
  // Où sont pris les mots proposés, pour les textes d'aide.
  source?: SearchSource;
  onChange: (value: string) => void;
  onChoose: (word: string) => void;
  onClear?: () => void;
}

// Un mot proposé, le début saisi en gras, et ses comptes à droite.
function KeywordOption({
  suggestion,
  typed,
}: {
  suggestion: KeywordSuggestion;
  typed: string;
}) {
  return (
    <>
      <span className="min-w-0 break-words">
        <HighlightedPrefix
          text={suggestion.word}
          typed={typed}
          normalize={foldAccents}
        />
      </span>
      <CountLabels labels={keywordCountLabels(suggestion)} />
    </>
  );
}

// Champ « Mot-clé » : chaque mot proposé compte les résultats de toutes ses
// formes, singulier et pluriel, accents ou non.
export function KeywordField({
  id,
  value,
  suggestions: { typed, data, loading },
  source = "notebooks",
  onChange,
  onChoose,
  onClear,
}: KeywordFieldProps) {
  return (
    <Combobox
      id={id}
      label="Mot-clé"
      hint={
        <>
          Par exemple : retraite, ou &quot;personnes âgées&quot; pour
          l’expression exacte
          <span className={fr.cx("fr-sr-only")}>
            . Choisir un mot proposé lance la recherche.
          </span>
        </>
      }
      name="q"
      value={value}
      onValueChange={onChange}
      options={data ?? []}
      optionKey={(suggestion) => suggestion.word}
      renderOption={(suggestion) => (
        <KeywordOption suggestion={suggestion} typed={typed} />
      )}
      onSelect={(suggestion) => onChoose(suggestion.word)}
      clearLabel="Effacer le mot-clé"
      onClear={onClear}
      emptyText={
        !loading && data?.length === 0 ? NO_WORD_TEXT[source] : undefined
      }
      footer={
        <HelpBox
          title="Vous ne trouvez pas votre mot ?"
          text={`Les suggestions reprennent les mots présents dans ${SOURCE_CORPUS[source]}. Accents, majuscules et pluriels ne comptent pas : essayez plutôt un mot proche.`}
          linkLabel="Comprendre la recherche par mot-clé"
          href="/faq"
        />
      }
      maxLength={MAX_KEYWORD_LENGTH}
    />
  );
}
