"use client";

import { fr } from "@codegouvfr/react-dsfr";
import { Select } from "@codegouvfr/react-dsfr/Select";
import { SelectCombobox, type SelectOption } from "./select-combobox";
import { useHydrated } from "./use-hydrated";

interface SelectFieldProps {
  id: string;
  label: string;
  hint: string;
  // Dit aux lecteurs d'écran que choisir une valeur relance la recherche.
  relaunchHint: string;
  name: string;
  options: readonly SelectOption[];
  initialValue: string;
  onChange?: (value: string) => void;
}

// Liste à choix unique du formulaire. Sans JavaScript, ou avant qu'il ne
// prenne la main, un `select` natif que le formulaire GET envoie tel quel ;
// ensuite, une liste à l'allure des suggestions du lieu.
export function SelectField({
  id,
  label,
  hint,
  relaunchHint,
  name,
  options,
  initialValue,
  onChange,
}: SelectFieldProps) {
  const hydrated = useHydrated();
  if (hydrated) {
    return (
      <SelectCombobox
        id={id}
        label={label}
        hint={
          <>
            {hint}
            <span className={fr.cx("fr-sr-only")}>. {relaunchHint}</span>
          </>
        }
        name={name}
        options={options}
        defaultValue={initialValue}
        onChange={onChange}
      />
    );
  }
  return (
    <Select
      label={label}
      hint={hint}
      className="fr-mb-0"
      nativeSelectProps={{
        id,
        name,
        defaultValue: initialValue,
        className: "in-data-[size=large]:py-3",
      }}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </Select>
  );
}
