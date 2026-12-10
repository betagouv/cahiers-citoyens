import { foldAccents } from "@/lib/page-search/fold-accents";

// Clavier d'une liste à choix unique, selon le motif « select-only combobox »
// d'ARIA 1.2 (APG) : le focus reste sur le combobox, l'option active est
// désignée par `aria-activedescendant`. Mêmes touches qu'un `<select>` natif.

export interface SelectState {
  open: boolean;
  activeIndex: number;
}

export interface SelectKeyResult {
  state: SelectState;
  // Choisir l'option active.
  select?: boolean;
  // Laisser aussi la touche faire son effet natif (Tab : focus suivant).
  native?: boolean;
}

const PAGE = 10;

function clamp(index: number, count: number): number {
  return Math.min(Math.max(index, 0), count - 1);
}

function closedKey(
  key: string,
  selectedIndex: number,
  count: number,
): SelectKeyResult | undefined {
  switch (key) {
    case "ArrowDown":
    case "ArrowUp":
    case "Enter":
    case " ":
      return { state: { open: true, activeIndex: selectedIndex } };
    case "Home":
      return { state: { open: true, activeIndex: 0 } };
    case "End":
      return { state: { open: true, activeIndex: count - 1 } };
    default:
      return undefined;
  }
}

function openKey(
  key: string,
  altKey: boolean,
  activeIndex: number,
  count: number,
): SelectKeyResult | undefined {
  function at(index: number): SelectKeyResult {
    return { state: { open: true, activeIndex: clamp(index, count) } };
  }
  const close = { open: false, activeIndex };
  switch (key) {
    case "ArrowDown":
      return at(activeIndex + 1);
    case "ArrowUp":
      return altKey ? { state: close, select: true } : at(activeIndex - 1);
    case "Home":
      return at(0);
    case "End":
      return at(count - 1);
    case "PageDown":
      return at(activeIndex + PAGE);
    case "PageUp":
      return at(activeIndex - PAGE);
    case "Enter":
    case " ":
      return { state: close, select: true };
    case "Tab":
      return { state: close, select: true, native: true };
    case "Escape":
      return { state: close };
    default:
      return undefined;
  }
}

// Le nouvel état après une touche, ou `undefined` si la touche garde son
// comportement natif.
export function selectKey(
  key: string,
  altKey: boolean,
  state: SelectState,
  count: number,
  selectedIndex: number,
): SelectKeyResult | undefined {
  return state.open
    ? openKey(key, altKey, state.activeIndex, count)
    : closedKey(key, selectedIndex, count);
}

// Recherche au clavier : la première option, après l'option active, dont le
// libellé commence par les lettres tapées, sans tenir compte des accents ni
// des majuscules. Une même lettre répétée passe d'une option à la suivante.
export function typeaheadIndex(
  labels: readonly string[],
  typed: string,
  activeIndex: number,
): number {
  const search = foldAccents(typed);
  const repeated = [...search].every((char) => char === search[0]);
  const prefix = repeated ? search[0] : search;
  const start = repeated ? activeIndex + 1 : activeIndex;
  for (let offset = 0; offset < labels.length; offset++) {
    const index = (start + offset) % labels.length;
    if (foldAccents(labels[index]).startsWith(prefix)) return index;
  }
  return -1;
}
