"use client";

import { type KeyboardEvent, useRef, useState } from "react";
import { type SelectState, selectKey, typeaheadIndex } from "./select-keys";

// Délai au-delà duquel une nouvelle lettre commence une nouvelle recherche.
const TYPEAHEAD_DELAY = 500;

function isTypeahead(event: KeyboardEvent): boolean {
  return (
    event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey
  );
}

// État d'une liste à choix unique : option choisie, liste ouverte ou non,
// option active pendant le parcours au clavier.
export function useSelectCombobox(
  labels: readonly string[],
  initialIndex: number,
  onChoose?: (index: number) => void,
) {
  const [selectedIndex, setSelectedIndex] = useState(initialIndex);
  const [state, setState] = useState<SelectState>({
    open: false,
    activeIndex: initialIndex,
  });
  const typed = useRef({ text: "", at: 0 });

  function choose(index: number) {
    setSelectedIndex(index);
    onChoose?.(index);
    setState({ open: false, activeIndex: index });
  }

  function close() {
    setState({ open: false, activeIndex: selectedIndex });
  }

  function typeahead(char: string, now: number) {
    const text =
      now - typed.current.at < TYPEAHEAD_DELAY
        ? typed.current.text + char
        : char;
    typed.current = { text, at: now };
    const from = state.open ? state.activeIndex : selectedIndex;
    const index = typeaheadIndex(labels, text, from);
    if (index !== -1) setState({ open: true, activeIndex: index });
  }

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    const result = selectKey(
      event.key,
      event.altKey,
      state,
      labels.length,
      selectedIndex,
    );
    if (result === undefined) {
      if (isTypeahead(event)) typeahead(event.key, Date.now());
      return;
    }
    if (result.native !== true) event.preventDefault();
    if (result.select === true) choose(state.activeIndex);
    else setState(result.state);
  }

  return {
    selectedIndex,
    state,
    choose,
    close,
    toggle() {
      if (state.open) close();
      else setState({ open: true, activeIndex: selectedIndex });
    },
    onKeyDown,
  };
}
