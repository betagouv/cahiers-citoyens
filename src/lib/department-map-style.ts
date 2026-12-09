import type { fr } from "@codegouvfr/react-dsfr";
import type { OverlayConfig } from "carte-facile";
import type {
  DataDrivenPropertyValueSpecification,
  FilterSpecification,
  StyleSpecification,
} from "maplibre-gl";
import {
  MISSING_DEPARTMENT_CODES,
  type OnlineDepartment,
  type PublicationStatus,
} from "./departments";

type ColorDecisions =
  typeof fr.colors.decisions | ReturnType<typeof fr.colors.getHex>["decisions"];

export interface MapPalette {
  status: Record<PublicationStatus, { fill: string; hover: string }>;
  hatch: string;
  border: string;
  background: string;
}

// Une seule table de couleurs : en variables CSS pour la légende, en hexadécimal
// pour MapLibre, qui ne lit pas les variables CSS.
// Bleu France, comme sur la maquette : en ligne en bleu moyen cerné de blanc,
// foncé au survol ; à venir en bleu très clair, cerné du même bleu moyen que
// les limites ; absent du fonds en blanc, hachuré de ce bleu moyen.
export function mapPalette(decisions: ColorDecisions): MapPalette {
  const contrast = decisions.background.contrast.blueFrance;
  const blank = decisions.background.default.grey;
  return {
    status: {
      online: {
        fill: decisions.artwork.minor.blueFrance.default,
        hover: decisions.background.actionHigh.blueFrance.default,
      },
      upcoming: { fill: contrast.default, hover: contrast.hover },
      missing: { fill: blank.default, hover: blank.hover },
    },
    hatch: decisions.border.default.blueFrance.default,
    border: decisions.border.default.blueFrance.default,
    background: blank.default,
  };
}

export const DEPARTMENTS_SOURCE_LAYER = "departements";
export const DEPARTMENTS_FILL_LAYER = "departments-fill";
const DEPARTMENTS_MISSING_LAYER = "departments-missing";
const DEPARTMENTS_HATCH_LAYER = "departments-hatch";
const DEPARTMENTS_LINE_LAYER = "departments-line";
const DEPARTMENTS_ONLINE_LINE_LAYER = "departments-online-line";
const LINE_WIDTH = 0.65;
export const HATCH_IMAGE = "hatch";
const BACKGROUND_LAYER = "background";

// Seuls les départements en ligne reçoivent un état : les autres gardent la
// couleur « à venir » par défaut, les hachures des départements absents du
// fonds numérisé venant d'une couche à part.
export function statusFeatureStates(
  online: readonly OnlineDepartment[],
): { code: string; status: PublicationStatus }[] {
  return online.map(({ code }) => ({ code, status: "online" }));
}

// Le statut arrive par l'état des entités (`statusFeatureStates`) : le style
// reste fixe, quels que soient les départements en ligne.
function fillColor(
  palette: MapPalette,
): DataDrivenPropertyValueSpecification<string> {
  function byStatus(shade: "fill" | "hover") {
    return [
      "match",
      ["feature-state", "status"],
      "online",
      palette.status.online[shade],
      palette.status.upcoming[shade],
    ] satisfies DataDrivenPropertyValueSpecification<string>;
  }
  return [
    "case",
    ["boolean", ["feature-state", "hover"], false],
    byStatus("hover"),
    byStatus("fill"),
  ];
}

const HATCH_SIZE = 12;
const HATCH_THICKNESS = 2;

// Motif de hachures diagonales sur fond transparent, à poser au-dessus du
// remplissage pour garder la couleur de survol. Il se raccorde bord à bord.
export function hatchImage(color: string): {
  width: number;
  height: number;
  data: Uint8Array;
} {
  const [red, green, blue] = [1, 3, 5].map((start) =>
    Number.parseInt(color.slice(start, start + 2), 16),
  );
  const data = new Uint8Array(HATCH_SIZE * HATCH_SIZE * 4);
  for (let y = 0; y < HATCH_SIZE; y++)
    for (let x = 0; x < HATCH_SIZE; x++) {
      if ((x + y) % HATCH_SIZE >= HATCH_THICKNESS) continue;
      data.set([red, green, blue, 255], (y * HATCH_SIZE + x) * 4);
    }
  return { width: HATCH_SIZE, height: HATCH_SIZE, data };
}

export interface DepartmentsSource {
  id: string;
  spec: StyleSpecification["sources"][string];
}

// La source vectorielle des départements, prise dans la surcouche Carte facile
// plutôt que recopiée, et dont les entités prennent pour identifiant leur code.
export function departmentsSource(overlay: OverlayConfig): DepartmentsSource {
  const layer = overlay.layers.find(
    (candidate) =>
      "source-layer" in candidate &&
      candidate["source-layer"] === DEPARTMENTS_SOURCE_LAYER,
  );
  const id =
    layer !== undefined && "source" in layer ? layer.source : undefined;
  const spec = id === undefined ? undefined : overlay.sources[id];
  if (id === undefined || spec?.type !== "vector")
    throw new Error("Carte facile ne fournit plus la couche des départements");
  return {
    id,
    spec: { ...spec, promoteId: { [DEPARTMENTS_SOURCE_LAYER]: "code" } },
  };
}

type Layer = StyleSpecification["layers"][number];

const missingFilter: FilterSpecification = [
  "in",
  ["get", "code"],
  ["literal", [...MISSING_DEPARTMENT_CODES]],
];

// Les départements absents du fonds numérisé : un fond propre, puis les
// hachures, transparentes entre les traits.
function missingLayers(
  source: DepartmentsSource,
  palette: MapPalette,
): Layer[] {
  return [
    {
      id: DEPARTMENTS_MISSING_LAYER,
      type: "fill",
      source: source.id,
      "source-layer": DEPARTMENTS_SOURCE_LAYER,
      filter: missingFilter,
      paint: {
        "fill-color": [
          "case",
          ["boolean", ["feature-state", "hover"], false],
          palette.status.missing.hover,
          palette.status.missing.fill,
        ],
      },
    },
    {
      id: DEPARTMENTS_HATCH_LAYER,
      type: "fill",
      source: source.id,
      "source-layer": DEPARTMENTS_SOURCE_LAYER,
      filter: missingFilter,
      paint: { "fill-pattern": HATCH_IMAGE },
    },
  ];
}

function lineLayers(source: DepartmentsSource, palette: MapPalette): Layer[] {
  return [
    {
      id: DEPARTMENTS_LINE_LAYER,
      type: "line",
      source: source.id,
      "source-layer": DEPARTMENTS_SOURCE_LAYER,
      paint: { "line-color": palette.border, "line-width": LINE_WIDTH },
    },
    // Le contour blanc des départements en ligne passe par-dessus le bleu
    // de leurs voisins. L'état des entités ne sert pas de filtre : il règle
    // l'opacité.
    {
      id: DEPARTMENTS_ONLINE_LINE_LAYER,
      type: "line",
      source: source.id,
      "source-layer": DEPARTMENTS_SOURCE_LAYER,
      paint: {
        "line-color": palette.background,
        "line-width": LINE_WIDTH,
        "line-opacity": ["match", ["feature-state", "status"], "online", 1, 0],
      },
    },
  ];
}

export function departmentMapStyle(
  source: DepartmentsSource,
  palette: MapPalette,
): StyleSpecification {
  return {
    version: 8,
    sources: { [source.id]: source.spec },
    layers: [
      {
        id: BACKGROUND_LAYER,
        type: "background",
        paint: { "background-color": palette.background },
      },
      {
        id: DEPARTMENTS_FILL_LAYER,
        type: "fill",
        source: source.id,
        "source-layer": DEPARTMENTS_SOURCE_LAYER,
        paint: { "fill-color": fillColor(palette) },
      },
      ...missingLayers(source, palette),
      ...lineLayers(source, palette),
    ],
  };
}
