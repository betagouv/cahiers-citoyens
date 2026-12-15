"use client";

import {
  SEARCH_SOURCES,
  SEARCH_SOURCE_LABELS,
  type SearchSource,
  parseSearchSource,
} from "@/lib/page-search/search-source";
import { SelectField } from "./select-field";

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

export function SourceField({ id, initialSource, onChange }: SourceFieldProps) {
  return (
    <SelectField
      id={id}
      label="Source"
      hint="Où chercher"
      relaunchHint="Changer de source relance la recherche."
      name="source"
      options={OPTIONS}
      initialValue={initialSource}
      onChange={(value) => onChange?.(parseSearchSource(value))}
    />
  );
}
