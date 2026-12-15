"use client";

import { DEBATE_THEMES } from "@/debate/contribution";
import {
  DEBATE_FORMATS,
  type DebateFilters,
  FORMAT_SLUGS,
  THEME_SLUGS,
  debateFilterParams,
  parseDebateFilters,
} from "@/lib/debate-search/debate-filters";
import { FORMAT_LABELS, THEME_LABELS } from "@/lib/debate-search/labels";
import type { SearchSource } from "@/lib/page-search/search-source";
import { SelectField } from "./select-field";

interface DebateFilterFieldsProps {
  id: string;
  source: SearchSource;
  filters: DebateFilters;
  onChange: (filters: DebateFilters) => void;
}

const THEME_OPTIONS = [
  { value: "", label: "Tous les thèmes" },
  ...DEBATE_THEMES.map((theme) => ({
    value: THEME_SLUGS[theme],
    label: THEME_LABELS[theme],
  })),
];

const FORMAT_OPTIONS = [
  { value: "", label: "Tous les formats" },
  ...DEBATE_FORMATS.map((format) => ({
    value: FORMAT_SLUGS[format],
    label: FORMAT_LABELS[format],
  })),
];

// Les sous-filtres « Thème » et « Format », propres au Grand Débat. Une autre
// source les remplace par des champs cachés : la page de résultats les reçoit,
// les écarte et peut dire qu'ils ont été retirés.
export function DebateFilterFields({
  id,
  source,
  filters,
  onChange,
}: DebateFilterFieldsProps) {
  const active = debateFilterParams(filters);
  if (source !== "debate") {
    return active.map(([name, value]) => (
      <input key={name} type="hidden" name={name} value={value} />
    ));
  }
  const values = Object.fromEntries(active);
  function change(name: "theme" | "format", value: string) {
    onChange(parseDebateFilters({ ...values, [name]: value }));
  }
  return (
    <>
      <div className="xl:min-w-0 xl:flex-1">
        <SelectField
          id={`${id}-theme`}
          label="Thème"
          hint="Sujet de la contribution"
          relaunchHint="Changer de thème relance la recherche."
          name="theme"
          options={THEME_OPTIONS}
          initialValue={values.theme ?? ""}
          onChange={(value) => change("theme", value)}
        />
      </div>
      <div className="xl:w-80">
        <SelectField
          id={`${id}-format`}
          label="Format"
          hint="Forme de la contribution"
          relaunchHint="Changer de format relance la recherche."
          name="format"
          options={FORMAT_OPTIONS}
          initialValue={values.format ?? ""}
          onChange={(value) => change("format", value)}
        />
      </div>
    </>
  );
}
