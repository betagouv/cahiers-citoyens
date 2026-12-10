import { describe, expect, it } from "vitest";
import { checkEntryHeader, isDirectory, printableName } from "./entry-name";

const FILE = 0o100644 << 16;

function check(name: string, externalFileAttributes = FILE) {
  return checkEntryHeader({ name, externalFileAttributes });
}

describe("checkEntryHeader", () => {
  it("accepte un fichier à la racine", () => {
    expect(check("CC_1.json")).toBeNull();
    expect(check("CC_1_1.png", 0)).toBeNull();
  });

  it.each([
    ["", "le nom est vide"],
    ["CC_1\n.json", "le nom contient un caractère de contrôle"],
    ["CC\u007f.json", "le nom contient un caractère de contrôle"],
    ["scans\\CC_1_1.png", "le nom contient une barre oblique inverse"],
    ["/etc/passwd", "le chemin est absolu"],
    ["C:CC_1.json", "le chemin est absolu"],
    ["../../escape.txt", "le chemin contient « .. »"],
    ["a/../CC_1.json", "le chemin contient « .. »"],
  ])("refuse le nom %j", (name, reason) => {
    const file = printableName(name);
    expect(check(name)).toEqual({
      file,
      code: "invalid-entry-name",
      message: `Fichier ${file} refusé : ${reason}.`,
    });
  });

  it("montre les caractères de contrôle en \\xNN", () => {
    expect(printableName("a\nb\u007f")).toBe("a\\x0ab\\x7f");
  });

  it("laisse passer les chemins, jugés par placeEntry", () => {
    expect(check("CC_1/CC_1_1.png")).toBeNull();
    expect(check("scans/")).toBeNull();
  });

  it("reconnaît un dossier à son nom ou à son mode", () => {
    expect(isDirectory({ name: "scans/", externalFileAttributes: FILE })).toBe(
      true,
    );
    expect(
      isDirectory({ name: "scans", externalFileAttributes: 0o40755 << 16 }),
    ).toBe(true);
    expect(
      isDirectory({ name: "CC_1.json", externalFileAttributes: FILE }),
    ).toBe(false);
  });

  it("refuse un lien symbolique", () => {
    expect(check("CC_1_1.png", (0o120777 << 16) >>> 0)).toEqual({
      file: "CC_1_1.png",
      code: "symlink-entry",
      message: "Fichier CC_1_1.png refusé : c'est un lien symbolique.",
    });
  });
});
