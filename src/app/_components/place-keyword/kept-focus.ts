"use client";

import { type RefObject, useEffect } from "react";

// Le champ qui vient de relancer la recherche. La page de résultats recrée le
// formulaire à chaque recherche : l'ancien champ disparaît, et le focus clavier
// avec lui. Gardé hors de React, seul à survivre à l'ancien formulaire.
let keptId = "";

export function keepFocus() {
  keptId = document.activeElement?.id ?? "";
}

// Rend le focus au même champ du nouveau formulaire, une fois, sauf si
// l'utilisateur l'a déjà posé ailleurs. `box` est un élément du formulaire :
// Next garde les pages précédentes, masquées, avec les mêmes identifiants.
export function useKeptFocus(box: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const id = keptId;
    keptId = "";
    const active = document.activeElement;
    if (id === "" || (active !== document.body && active?.id !== id)) return;
    box.current
      ?.closest("form")
      ?.querySelector<HTMLElement>(`[id="${id}"]`)
      ?.focus({ preventScroll: true });
  }, [box]);
}
