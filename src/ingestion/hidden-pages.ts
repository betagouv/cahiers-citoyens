interface PageText {
  number: number;
  text: string;
}

// Une page de la version remplacée.
export interface PreviousPage extends PageText {
  hiddenAt: Date | null;
}

export interface KeptHiddenPages<P> {
  pages: (P & { hiddenAt: Date | null })[];
  // Pages masquées que la nouvelle version remet en ligne : leur texte a changé.
  unhidden: number[];
}

// Une page de la nouvelle version reste masquée si la version remplacée
// masquait ce numéro avec exactement le même texte. Un texte changé est une
// correction de Condorcet à relire : la page revient en ligne et le dépôt la
// signale. Un numéro disparu ne revient pas en ligne.
export function keepHiddenPages<P extends PageText>(
  previous: readonly PreviousPage[],
  next: readonly P[],
): KeptHiddenPages<P> {
  const hidden = new Map(
    previous
      .filter(({ hiddenAt }) => hiddenAt !== null)
      .map((page) => [page.number, page]),
  );
  const unhidden: number[] = [];
  const pages = next.map((page) => {
    const before = hidden.get(page.number);
    if (before === undefined) return { ...page, hiddenAt: null };
    if (before.text === page.text)
      return { ...page, hiddenAt: before.hiddenAt };
    unhidden.push(page.number);
    return { ...page, hiddenAt: null };
  });
  return { pages, unhidden };
}
