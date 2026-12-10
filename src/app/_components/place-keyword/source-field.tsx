"use client";

import { fr } from "@codegouvfr/react-dsfr";
import { Select } from "@codegouvfr/react-dsfr/Select";
import {
  SEARCH_SOURCES,
  SEARCH_SOURCE_LABELS,
  type SearchSource,
  parseSearchSource,
} from "@/lib/page-search/search-source";
import { SelectCombobox } from "./select-combobox";
import { useHydrated } from "./use-hydrated";

interface SourceFieldProps {
  id: string;
  initialSource: SearchSource;
  // Prévient le formulaire, qui adapte les suggestions et le bouton.
  onChange?: (source: SearchSource) => void;
}

const OPTIONS = SEARCH_SOURCES.map((source) => ({
  value: source,
  label: SEARCH_SOURCE_LABELS[source],
}));

// Liste « Source ». Sans JavaScript, ou avant qu'il ne prenne la main, un
// `select` natif que le formulaire GET envoie tel quel ; ensuite, une liste à
// l'allure des suggestions du lieu.
export function SourceField({ id, initialSource, onChange }: SourceFieldProps) {
  const hydrated = useHydrated();
  if (hydrated) {
    return (
      <SelectCombobox
        id={id}
        label="Source"
        hint={
          <>
            Où chercher
            <span className={fr.cx("fr-sr-only")}>
              . Changer de source relance la recherche.
            </span>
          </>
        }
        name="source"
        options={OPTIONS}
        defaultValue={initialSource}
        onChange={(value) => onChange?.(parseSearchSource(value))}
      />
    );
  }
  return (
    <Select
      label="Source"
      hint="Où chercher"
      className="fr-mb-0"
      nativeSelectProps={{
        id,
        name: "source",
        defaultValue: initialSource,
        className: "py-3",
      }}
    >
      {OPTIONS.map(({ value, label }) => (
        <option key={value} value={value}>
          {label}
        </option>
      ))}
    </Select>
  );
}
