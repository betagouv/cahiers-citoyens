import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CountLabels } from "./count-labels";

describe("CountLabels", () => {
  it("empile les comptes, en gras, séparés par des virgules lues seulement", () => {
    const html = renderToStaticMarkup(
      <CountLabels labels={["7 pages", "40 contributions"]} />,
    );

    expect(html).toContain("font-bold");
    expect(html).toContain('<span class="fr-sr-only">, </span>7 pages');
    expect(html).toContain(
      '<span class="fr-sr-only">, </span>40 contributions',
    );
  });

  it("dit « À venir » en gris sans compte", () => {
    const html = renderToStaticMarkup(
      <CountLabels labels={[]} emptyLabel="À venir" />,
    );

    expect(html).toContain("text-[var(--text-mention-grey)]");
    expect(html).toContain("À venir");
  });

  it("n'affiche rien sans compte ni libellé de remplacement", () => {
    expect(renderToStaticMarkup(<CountLabels labels={[]} />)).toBe("");
  });
});
