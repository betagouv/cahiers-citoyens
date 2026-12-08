import { fr } from "@codegouvfr/react-dsfr";
import type { OverlayConfig } from "carte-facile";
import { describe, expect, it } from "vitest";
import {
  departmentMapStyle,
  departmentsSource,
  hatchImage,
  mapPalette,
  statusFeatureStates,
} from "./department-map-style";

const overlay: OverlayConfig = {
  sources: {
    "admin-boundaries": {
      type: "vector",
      url: "https://tiles.example/admin.json",
    },
  },
  layers: [
    {
      id: "communes",
      type: "line",
      source: "admin-boundaries",
      "source-layer": "communes",
    },
    {
      id: "departements",
      type: "line",
      source: "admin-boundaries",
      "source-layer": "departements",
    },
  ],
};

describe("departmentsSource", () => {
  it("reprend la source des départements et les identifie par leur code", () => {
    expect(departmentsSource(overlay)).toEqual({
      id: "admin-boundaries",
      spec: {
        type: "vector",
        url: "https://tiles.example/admin.json",
        promoteId: { departements: "code" },
      },
    });
  });

  it("échoue si la surcouche n'a plus de couche des départements", () => {
    expect(() =>
      departmentsSource({ ...overlay, layers: overlay.layers.slice(0, 1) }),
    ).toThrow();
  });
});

describe("mapPalette", () => {
  it("donne à la légende les variables CSS du DSFR", () => {
    expect(mapPalette(fr.colors.decisions).status.online.fill).toBe(
      "var(--artwork-minor-blue-france)",
    );
  });

  it("donne à MapLibre des couleurs hexadécimales qui suivent le thème", () => {
    const light = mapPalette(fr.colors.getHex({ isDark: false }).decisions);
    const dark = mapPalette(fr.colors.getHex({ isDark: true }).decisions);
    expect(light.status.upcoming.fill).toMatch(/^#[0-9a-f]{6}$/);
    expect(light.status.upcoming.fill).not.toBe(dark.status.upcoming.fill);
  });
});

describe("departmentMapStyle", () => {
  const palette = mapPalette(fr.colors.getHex({ isDark: false }).decisions);
  const style = departmentMapStyle(departmentsSource(overlay), palette);
  function paint(id: string) {
    const layer = style.layers.find((candidate) => candidate.id === id);
    return layer !== undefined && "paint" in layer ? layer.paint : undefined;
  }

  it("peint en blanc les départements absents du fonds, sous les hachures", () => {
    expect(palette.status.missing.fill).toBe("#ffffff");
    expect(paint("departments-missing")).toEqual({
      "fill-color": [
        "case",
        ["boolean", ["feature-state", "hover"], false],
        palette.status.missing.hover,
        "#ffffff",
      ],
    });
    expect(style.layers.map(({ id }) => id)).toEqual([
      "background",
      "departments-fill",
      "departments-missing",
      "departments-hatch",
      "departments-line",
      "departments-online-line",
    ]);
  });

  it("cerne de blanc les seuls départements en ligne", () => {
    expect(paint("departments-online-line")).toEqual({
      "line-color": "#ffffff",
      "line-width": 0.65,
      "line-opacity": ["match", ["feature-state", "status"], "online", 1, 0],
    });
  });
});

describe("statusFeatureStates", () => {
  it("marque en ligne chaque département qui a un cahier publié", () => {
    expect(
      statusFeatureStates([
        {
          code: "04",
          name: "Alpes-de-Haute-Provence",
          notebookCount: 1,
          lastPublishedMonth: "2027-04",
        },
        {
          code: "973",
          name: "Guyane",
          notebookCount: 2,
          lastPublishedMonth: "2027-04",
        },
      ]),
    ).toEqual([
      { code: "04", status: "online" },
      { code: "973", status: "online" },
    ]);
  });
});

describe("hatchImage", () => {
  it("trace des diagonales de la couleur donnée sur fond transparent", () => {
    const { width, height, data } = hatchImage("#a1b2c3");
    expect(data).toHaveLength(width * height * 4);
    expect([...data.slice(0, 4)]).toEqual([0xa1, 0xb2, 0xc3, 255]);
    const middle = (Math.floor(height / 2) * width + 1) * 4;
    expect(data[middle + 3]).toBe(0);
  });
});
