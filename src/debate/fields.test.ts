import { describe, expect, it } from "vitest";
import {
  authorType,
  columnIndex,
  optionalText,
  optionalTimestamp,
  requiredTimestamp,
} from "./fields";

describe("optionalText", () => {
  it("retire les espaces et rend vide un champ blanc", () => {
    expect(optionalText("  un texte \n")).toBe("un texte");
    expect(optionalText(" \n ")).toBeNull();
  });
});

describe("timestamps", () => {
  it("garde l'horodatage de l'export", () => {
    expect(requiredTimestamp("2019-01-29 17:57:45", "createdAt")).toBe(
      "2019-01-29 17:57:45",
    );
    expect(optionalTimestamp("", "updatedAt")).toBeNull();
  });

  it("refuse un horodatage absent ou illisible", () => {
    expect(() => requiredTimestamp("", "createdAt")).toThrow(
      "createdAt : horodatage absent",
    );
    expect(() => optionalTimestamp("29/01/2019", "updatedAt")).toThrow(
      "updatedAt : horodatage illisible « 29/01/2019 »",
    );
  });
});

describe("authorType", () => {
  it("traduit les quatre libellés de la plateforme", () => {
    expect(
      [
        "Citoyen / Citoyenne",
        "Élu / élue et Institution",
        "Organisation à but non lucratif",
        "Organisation à but lucratif",
        "",
      ].map(authorType),
    ).toEqual([
      "citizen",
      "elected_official_or_institution",
      "non_profit_organization",
      "for_profit_organization",
      null,
    ]);
  });

  it("refuse un libellé inconnu", () => {
    expect(() => authorType("Robot")).toThrow("authorType inconnu : « Robot »");
  });
});

describe("columnIndex", () => {
  it("trouve une colonne et refuse une colonne absente", () => {
    expect(columnIndex(["id", "title"], "title")).toBe(1);
    expect(() => columnIndex(["id"], "title")).toThrow(
      "colonne absente : « title »",
    );
  });
});
