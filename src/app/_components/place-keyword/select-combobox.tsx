"use client";

import type { FocusEvent, ReactNode } from "react";
import { fr } from "@codegouvfr/react-dsfr";
import { ComboboxPopup, optionId } from "./combobox-popup";
import { useSelectCombobox } from "./use-select-combobox";

export interface SelectOption {
  value: string;
  label: string;
}

interface SelectComboboxProps {
  id: string;
  label: string;
  hint: ReactNode;
  // Nom du champ caché envoyé avec le formulaire.
  name: string;
  options: readonly SelectOption[];
  defaultValue: string;
  onChange?: (value: string) => void;
}

function SelectLabel({
  id,
  label,
  hint,
}: Pick<SelectComboboxProps, "id" | "label" | "hint">) {
  return (
    <div id={`${id}-label`} className={fr.cx("fr-label")}>
      {label}
      <span className={fr.cx("fr-hint-text")}>{hint}</span>
    </div>
  );
}

// Liste à choix unique au motif « select-only combobox » d'ARIA 1.2 : un
// `select` dont la liste ouverte a l'allure des suggestions du lieu. Le choix
// part dans un champ caché.
export function SelectCombobox({
  id,
  label,
  hint,
  name,
  options,
  defaultValue,
  onChange,
}: SelectComboboxProps) {
  const labels = options.map((option) => option.label);
  const box = useSelectCombobox(
    labels,
    Math.max(
      options.findIndex((option) => option.value === defaultValue),
      0,
    ),
    // Seul un changement prévient : rechoisir la même option ne fait rien.
    (index) => {
      if (index !== box.selectedIndex) onChange?.(options[index].value);
    },
  );
  const selected = options[box.selectedIndex];
  const { open, activeIndex } = box.state;
  return (
    <div
      className={fr.cx("fr-select-group", "fr-mb-0")}
      // La liste se ferme quand le focus quitte le combobox.
      onBlur={(event: FocusEvent<HTMLElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget)) box.close();
      }}
    >
      <SelectLabel id={id} label={label} hint={hint} />
      <div className="fr-mt-1w relative">
        <div
          id={id}
          role="combobox"
          tabIndex={0}
          aria-labelledby={`${id}-label`}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={`${id}-listbox`}
          aria-activedescendant={open ? optionId(id, activeIndex) : undefined}
          className={`${fr.cx("fr-select")} cursor-pointer py-3 select-none`}
          onClick={box.toggle}
          onKeyDown={box.onKeyDown}
        >
          {selected.label}
        </div>
        <input type="hidden" name={name} value={selected.value} />
        <ComboboxPopup
          id={id}
          label={label}
          expanded={open}
          options={labels}
          activeIndex={open ? activeIndex : -1}
          onChoose={box.choose}
          emptyText={undefined}
        />
      </div>
    </div>
  );
}
