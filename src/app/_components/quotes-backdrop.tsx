// Le motif de guillemets de la maquette, posé derrière le contenu d'une
// section `relative` : purement décoratif, ignoré des lecteurs d'écran.
export function QuotesBackdrop({ variant }: { variant: "hero" | "reading" }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- SVG décoratif, sans optimisation à attendre de next/image
    <img
      src={`/images/quotes-${variant}.svg`}
      alt=""
      aria-hidden="true"
      className={`quotes-backdrop quotes-backdrop--${variant} pointer-events-none absolute inset-0 size-full object-cover`}
    />
  );
}
