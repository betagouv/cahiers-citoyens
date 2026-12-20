// Les graphiques de DSFR Chart sont des composants web : leurs attributs
// sont des textes, les listes y passent en JSON.
declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "bar-chart": React.HTMLAttributes<HTMLElement> & {
        x: string;
        y: string;
        name: string;
        stacked?: "true";
        "selected-palette"?: string;
        "unit-tooltip"?: string;
        "aspect-ratio"?: string;
      };
    }
  }
}

export {};
