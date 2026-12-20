"use client";

import { useEffect } from "react";
import "@gouvfr/dsfr-chart/BarChart.css";

export interface ChartSeries {
  name: string;
  values: number[];
}

// Le graphique en barres de DSFR Chart. La balise `<bar-chart>` est rendue
// par le serveur ; le module qui la définit ne se charge que dans le
// navigateur, où il dessine le graphique. Le résumé écrit dit l'essentiel
// sans le dessin.
export function BarChart({
  labels,
  series,
  unit,
  summary,
}: {
  labels: string[];
  series: ChartSeries[];
  // L'unité de l'infobulle : « cahiers », « visites ».
  unit: string;
  summary: string;
}) {
  useEffect(() => {
    void import("@gouvfr/dsfr-chart/BarChart");
  }, []);
  return (
    <figure className="fr-m-0">
      <bar-chart
        aria-hidden="true"
        x={JSON.stringify([labels])}
        y={JSON.stringify(series.map(({ values }) => values))}
        name={JSON.stringify(series.map(({ name }) => name))}
        stacked={series.length > 1 ? "true" : undefined}
        selected-palette="categorical"
        unit-tooltip={unit}
        aspect-ratio="2.5"
      />
      <figcaption className="fr-hint-text fr-mt-1w fr-mb-0">
        {summary}
      </figcaption>
    </figure>
  );
}
