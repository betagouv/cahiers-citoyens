"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";

export interface LinkSegment {
  label: string;
  href: string;
  active: boolean;
}

// Le contrôle segmenté du DSFR, dont chaque choix mène à une adresse : la
// vue choisie se lit dans l'URL et se partage. Le choix reste coché pendant
// le chargement de la nouvelle page.
export function LinkSegments({
  legend,
  segments,
}: {
  legend: string;
  segments: LinkSegment[];
}) {
  const router = useRouter();
  const name = useId();
  const [chosen, setChosen] = useState<string>();
  return (
    <fieldset className="fr-segmented fr-segmented--sm">
      <legend className="fr-segmented__legend fr-sr-only">{legend}</legend>
      <div className="fr-segmented__elements">
        {segments.map(({ label, href, active }) => (
          <div key={href} className="fr-segmented__element">
            <input
              type="radio"
              id={`${name}-${href}`}
              name={name}
              checked={chosen === undefined ? active : chosen === href}
              onChange={() => {
                setChosen(href);
                router.push(href);
              }}
            />
            <label className="fr-label" htmlFor={`${name}-${href}`}>
              {label}
            </label>
          </div>
        ))}
      </div>
    </fieldset>
  );
}
