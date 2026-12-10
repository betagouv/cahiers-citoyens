import { describe, expect, it } from "vitest";
import { detectLayout, type Layout, placeEntry } from "./entry-placement";

const FILE = 0o100644 << 16;
const DIRECTORY = 0o40755 << 16;

const FLAT: Layout = { kind: "flat" };
const FOLDERS: Layout = { kind: "folders", misplaced: new Set() };

function place(layout: Layout, name: string, externalFileAttributes = FILE) {
  return placeEntry(layout, { name, externalFileAttributes });
}

describe("detectLayout", () => {
  it("range en dossiers dès qu'un nom contient une barre oblique", () => {
    expect(detectLayout(["CC_1.json", "CC_1_1.png"])).toEqual(FLAT);
    expect(detectLayout([])).toEqual(FLAT);
    expect(detectLayout(["manifest.json", "CC_1/"])).toEqual(FOLDERS);
  });

  it("note les cahiers dont une image est restée à la racine", () => {
    expect(
      detectLayout(["CC_1.json", "CC_1_1.png", "CC_2/CC_2_1.png", "x.txt"]),
    ).toEqual({ kind: "folders", misplaced: new Set(["CC_1"]) });
  });
});

describe("placeEntry, à plat", () => {
  it("rattache JSON et images à leur cahier", () => {
    expect(place(FLAT, "CC_1.json")).toEqual({
      kind: "notebook",
      file: { kind: "json", id: "CC_1" },
    });
    expect(place(FLAT, "CC_1_3.jpg")).toEqual({
      kind: "notebook",
      file: { kind: "image", id: "CC_1", page: 3 },
    });
  });

  it("refuse un dossier et un fichier inconnu", () => {
    expect(place(FLAT, "scans", DIRECTORY)).toEqual({
      kind: "rejected",
      error: {
        file: "scans",
        code: "nested-entry",
        message:
          "Fichier scans refusé : le ZIP ne doit contenir aucun dossier.",
      },
    });
    expect(place(FLAT, "notes.txt")).toMatchObject({
      kind: "rejected",
      error: { file: "notes.txt", code: "unlisted-file" },
    });
  });
});

describe("placeEntry, en dossiers", () => {
  it("rattache les fichiers d'un dossier à son cahier", () => {
    expect(place(FOLDERS, "CC_1/CC_1.json")).toEqual({
      kind: "notebook",
      file: { kind: "json", id: "CC_1" },
    });
    expect(place(FOLDERS, "CC_1/CC_1_2.png")).toEqual({
      kind: "notebook",
      file: { kind: "image", id: "CC_1", page: 2 },
    });
  });

  it("prend tout JSON de la racine pour un manifeste", () => {
    expect(place(FOLDERS, "20261203_EPCC001.json")).toEqual({
      kind: "manifest",
    });
  });

  it("ignore un dossier du premier niveau", () => {
    expect(place(FOLDERS, "CC_1/")).toEqual({ kind: "skipped" });
    expect(place(FOLDERS, "CC_1", DIRECTORY)).toEqual({ kind: "skipped" });
  });

  it("refuse un fichier rangé dans le dossier d'un autre cahier", () => {
    expect(place(FOLDERS, "CC_2/CC_1_1.png")).toEqual({
      kind: "rejected",
      error: {
        notebook: "CC_1",
        file: "CC_2/CC_1_1.png",
        code: "wrong-folder",
        message:
          "CC_2/CC_1_1.png appartient au cahier CC_1 : le ranger dans le dossier CC_1/.",
      },
    });
  });

  it("refuse un fichier inconnu dans un dossier, sous son chemin complet", () => {
    expect(place(FOLDERS, "CC_1/notes.txt")).toMatchObject({
      kind: "rejected",
      error: { file: "CC_1/notes.txt", code: "unlisted-file" },
    });
  });

  it("refuse plus d'un niveau de dossier", () => {
    const message =
      "un seul niveau de dossier est admis, <id_cahier>/<fichier>";
    expect(place(FOLDERS, "CC_1/scans/CC_1_1.png")).toEqual({
      kind: "rejected",
      error: {
        file: "CC_1/scans/CC_1_1.png",
        code: "nested-entry",
        message: `Fichier CC_1/scans/CC_1_1.png refusé : ${message}.`,
      },
    });
    expect(place(FOLDERS, "CC_1/scans/")).toEqual({
      kind: "rejected",
      error: {
        file: "CC_1/scans/",
        code: "nested-entry",
        message: `Fichier CC_1/scans/ refusé : ${message}.`,
      },
    });
  });

  it("refuse une image de cahier à la racine, et tout autre fichier", () => {
    expect(place(FOLDERS, "CC_1_1.png")).toEqual({
      kind: "rejected",
      error: {
        notebook: "CC_1",
        file: "CC_1_1.png",
        code: "mixed-layout",
        message:
          "Le ZIP mélange les deux rangements : CC_1_1.png est à la racine alors que d'autres fichiers sont dans des dossiers. Tout mettre à la racine, ou chaque cahier dans son dossier CC_1/ avec un manifeste.",
      },
    });
    const misplaced: Layout = { kind: "folders", misplaced: new Set(["CC_1"]) };
    expect(place(misplaced, "CC_1.json")).toMatchObject({
      kind: "rejected",
      error: { notebook: "CC_1", file: "CC_1.json", code: "mixed-layout" },
    });
    expect(place(misplaced, "é.json")).toEqual({ kind: "manifest" });
    expect(place(FOLDERS, "notes.txt")).toEqual({
      kind: "rejected",
      error: {
        file: "notes.txt",
        code: "unlisted-file",
        message:
          "Fichier en trop : notes.txt. Quand les cahiers sont rangés dans des dossiers, la racine du ZIP ne contient que le manifeste .json.",
      },
    });
  });
});
