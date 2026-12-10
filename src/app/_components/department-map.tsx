"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { fr } from "@codegouvfr/react-dsfr";
import { useIsDark } from "@codegouvfr/react-dsfr/useIsDark";
import type { LngLatBoundsLike, Map as MapLibreMap } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import {
  DEPARTMENTS_FILL_LAYER,
  DEPARTMENTS_SOURCE_LAYER,
  type DepartmentsSource,
  HATCH_IMAGE,
  departmentMapStyle,
  departmentsSource,
  hatchImage,
  mapPalette,
  statusFeatureStates,
} from "@/lib/department-map-style";
import type { DebateCounts } from "@/lib/debate-search/debate-departments";
import { type OnlineDepartment, departmentTooltip } from "@/lib/departments";
import { MAP_SIZE } from "@/lib/department-map-size";
import {
  areaHref,
  areaHrefByCode,
  publishedAreas,
} from "@/lib/published-areas";

const METROPOLE: LngLatBoundsLike = [
  [-5.2, 41.3],
  [9.6, 51.1],
];

const OVERSEAS: readonly { name: string; bounds: LngLatBoundsLike }[] = [
  { name: "Guadeloupe", bounds: [-61.85, 15.83, -61.0, 16.52] },
  { name: "Martinique", bounds: [-61.25, 14.38, -60.8, 14.89] },
  { name: "Guyane", bounds: [-54.6, 2.1, -51.6, 5.8] },
  { name: "La Réunion", bounds: [55.2, -21.4, 55.85, -20.85] },
  { name: "Mayotte", bounds: [44.98, -13.0, 45.32, -12.63] },
];

const FIT_PADDING = 4;

// Les tuiles des départements commencent au zoom 3 : en dessous, un encart
// resterait vide. La Guyane, la plus étendue, y mesure 42 px de haut, d'où sa
// rangée de 44 px.
const MIN_ZOOM = 3;

// MapLibre cherche son worker à côté de son propre module, qu'il ne retrouve
// pas une fois regroupé par Turbopack : on lui donne l'URL du fichier publié.
const MAPLIBRE_WORKER_URL = new URL(
  "maplibre-gl/dist/maplibre-gl-worker.mjs",
  import.meta.url,
).href;

interface Tooltip {
  x: number;
  y: number;
  text: string;
}

interface LoadedMap {
  map: MapLibreMap;
  source: DepartmentsSource;
}

// Ce que la carte sait des départements en ligne, indexé par code.
interface OnlineIndex {
  departments: readonly OnlineDepartment[];
  byCode: ReadonlyMap<string, OnlineDepartment>;
  hrefByCode: ReadonlyMap<string, string>;
  debateCounts: DebateCounts;
}

function onlineIndex(
  departments: readonly OnlineDepartment[],
  debateCounts: DebateCounts,
): OnlineIndex {
  return {
    departments,
    byCode: new Map(
      departments.map((department) => [department.code, department]),
    ),
    hrefByCode: areaHrefByCode(publishedAreas(departments)),
    debateCounts,
  };
}

// Constante : un `{}` neuf à chaque rendu recréerait la carte.
const NO_DEBATE: DebateCounts = {};

// Où mène un département : la recherche de sa zone s'il a des cahiers, sinon
// la sienne s'il a des contributions du Grand Débat ; rien sans contenu.
function departmentHref(online: OnlineIndex, code: string): string | undefined {
  return (
    online.hrefByCode.get(code) ??
    ((online.debateCounts[code] ?? 0) > 0
      ? areaHref({ codes: [code] })
      : undefined)
  );
}

interface MapCallbacks {
  online: OnlineIndex;
  isDark: () => boolean;
  onLoad: (loaded: LoadedMap) => void;
  onTooltip: (tooltip: Tooltip | null) => void;
  onNavigate: (href: string) => void;
}

function paletteFor(isDark: boolean) {
  return mapPalette(fr.colors.getHex({ isDark }).decisions);
}

function styleFor(source: DepartmentsSource, isDark: boolean) {
  return departmentMapStyle(source, paletteFor(isDark));
}

function stringProperty(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function bindHover(
  map: MapLibreMap,
  source: DepartmentsSource,
  callbacks: MapCallbacks,
) {
  function feature(code: string) {
    return {
      source: source.id,
      sourceLayer: DEPARTMENTS_SOURCE_LAYER,
      id: code,
    };
  }
  let hovered: string | undefined;
  function setHovered(code: string | undefined) {
    if (hovered !== undefined)
      map.setFeatureState(feature(hovered), { hover: false });
    hovered = code;
    if (code !== undefined) map.setFeatureState(feature(code), { hover: true });
  }
  map.on("mousemove", DEPARTMENTS_FILL_LAYER, (event) => {
    const properties = event.features?.[0]?.properties;
    const code = stringProperty(properties?.code);
    const name = stringProperty(properties?.nom);
    if (code === undefined || name === undefined) return;
    setHovered(code);
    const { online } = callbacks;
    map.getCanvas().style.cursor =
      departmentHref(online, code) === undefined ? "" : "pointer";
    callbacks.onTooltip({
      x: event.point.x,
      y: event.point.y,
      text: departmentTooltip(
        name,
        code,
        online.byCode.get(code),
        online.debateCounts[code],
      ),
    });
  });
  map.on("mouseleave", DEPARTMENTS_FILL_LAYER, () => {
    setHovered(undefined);
    map.getCanvas().style.cursor = "";
    callbacks.onTooltip(null);
  });
  map.on("load", () => {
    for (const { code, status } of statusFeatureStates(
      callbacks.online.departments,
    ))
      map.setFeatureState(feature(code), { status });
  });
}

function bindEvents(
  map: MapLibreMap,
  source: DepartmentsSource,
  bounds: LngLatBoundsLike,
  callbacks: MapCallbacks,
) {
  bindHover(map, source, callbacks);
  const createdDark = callbacks.isDark();
  // Le motif des hachures n'est pas dans le style : MapLibre le réclame, y
  // compris après un changement de style.
  map.on("styleimagemissing", (event) => {
    if (event.id !== HATCH_IMAGE) return;
    map.addImage(
      HATCH_IMAGE,
      hatchImage(paletteFor(callbacks.isDark()).hatch),
      {
        pixelRatio: 2,
      },
    );
  });
  map.on("load", () => {
    callbacks.onLoad({ map, source });
    if (callbacks.isDark() !== createdDark)
      map.setStyle(styleFor(source, callbacks.isDark()));
  });
  map.on("resize", () => {
    map.fitBounds(bounds, { padding: FIT_PADDING, animate: false });
  });
  map.on("click", DEPARTMENTS_FILL_LAYER, (event) => {
    const code = stringProperty(event.features?.[0]?.properties?.code);
    const href =
      code === undefined ? undefined : departmentHref(callbacks.online, code);
    if (href !== undefined) callbacks.onNavigate(href);
  });
}

// MapLibre touche `window` dès l'import : chargé ici, il ne s'évalue jamais
// côté serveur. Carte facile l'importe aussi.
async function createMap(
  container: HTMLElement,
  bounds: LngLatBoundsLike,
  callbacks: MapCallbacks,
): Promise<MapLibreMap> {
  const [maplibre, { mapOverlays }] = await Promise.all([
    import("maplibre-gl"),
    import("carte-facile"),
  ]);
  maplibre.setWorkerUrl(MAPLIBRE_WORKER_URL);
  const source = departmentsSource(
    mapOverlays.administrativeBoundaries.neutral,
  );
  const map = new maplibre.Map({
    container,
    style: styleFor(source, callbacks.isDark()),
    bounds,
    fitBoundsOptions: { padding: FIT_PADDING },
    minZoom: MIN_ZOOM,
    interactive: false,
    attributionControl: false,
    renderWorldCopies: false,
  });
  bindEvents(map, source, bounds, callbacks);
  return map;
}

function useDepartmentMap(
  container: HTMLDivElement | null,
  bounds: LngLatBoundsLike,
  online: OnlineIndex,
  onTooltip: (tooltip: Tooltip | null) => void,
) {
  const router = useRouter();
  const { isDark } = useIsDark();
  const isDarkRef = useRef(isDark);
  const loadedRef = useRef<LoadedMap | null>(null);

  useEffect(() => {
    isDarkRef.current = isDark;
    const loaded = loadedRef.current;
    if (loaded !== null) loaded.map.setStyle(styleFor(loaded.source, isDark));
  }, [isDark]);

  useEffect(() => {
    if (container === null) return;
    const created = createMap(container, bounds, {
      online,
      isDark: () => isDarkRef.current,
      onLoad: (loaded) => {
        loadedRef.current = loaded;
      },
      onTooltip,
      onNavigate: (href) => router.push(href),
    });
    return () => {
      loadedRef.current = null;
      void created.then((map) => map.remove());
    };
  }, [bounds, container, online, onTooltip, router]);
}

interface MapFrameProps {
  bounds: LngLatBoundsLike;
  online: OnlineIndex;
}

// L'infobulle de la maquette, au-dessus du pointeur : texte de 12 px sur fond
// blanc, filet gris en bas, flèche cernée du même gris, ombre « overlap ».
function MapTooltip({ x, y, text }: Tooltip) {
  return (
    <div
      className="pointer-events-none absolute z-10 flex -translate-x-1/2 -translate-y-full flex-col items-center drop-shadow-[0_4px_6px_rgba(0,0,18,0.16)]"
      style={{ left: x, top: y - 8 }}
    >
      <p className="fr-text--xs fr-m-0 whitespace-nowrap bg-[var(--background-overlap-grey)] p-2 text-[var(--text-default-grey)] [border-bottom:1px_solid_var(--border-default-grey)]">
        {text}
      </p>
      <span className="relative block h-1.5 w-2">
        <span className="absolute inset-x-0 top-0 h-1.5 bg-[var(--border-default-grey)] [clip-path:polygon(0_0,100%_0,50%_100%)]" />
        <span className="absolute inset-x-0 -top-0.5 h-1.5 bg-[var(--background-overlap-grey)] [clip-path:polygon(0_0,100%_0,50%_100%)]" />
      </span>
    </div>
  );
}

function MapFrame({ bounds, online }: MapFrameProps) {
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const [tooltip, setTooltip] = useState<Tooltip | null>(null);
  useDepartmentMap(container, bounds, online, setTooltip);

  return (
    <div className="relative h-full w-full">
      <div ref={setContainer} className="h-full w-full" />
      {tooltip !== null && <MapTooltip {...tooltip} />}
    </div>
  );
}

// Carte à la souris seulement : clavier et lecteurs d'écran passent par la
// liste d'étiquettes voisine, qui mène aux mêmes pages.
// Comme sur la maquette : un carré de 330 px (440 px sur grand écran), la
// métropole au centre, les encarts d'outre-mer empilés en bas à gauche.
export function DepartmentMap({
  departments,
  debateCounts = NO_DEBATE,
}: {
  departments: readonly OnlineDepartment[];
  debateCounts?: DebateCounts;
}) {
  const online = useMemo(
    () => onlineIndex(departments, debateCounts),
    [departments, debateCounts],
  );
  return (
    <div aria-hidden="true" className={MAP_SIZE}>
      <div className="absolute inset-0">
        <MapFrame bounds={METROPOLE} online={online} />
      </div>
      <div className="absolute bottom-[2%] left-[3%] grid h-[40%] w-[8%] grid-rows-[1fr_1fr_2.75rem_1fr_1fr] gap-1">
        {OVERSEAS.map(({ name, bounds }) => (
          <MapFrame key={name} bounds={bounds} online={online} />
        ))}
      </div>
    </div>
  );
}
