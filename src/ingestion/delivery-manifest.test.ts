import { describe, expect, it } from "vitest";
import { checkManifest } from "./delivery-manifest";
import { notebookIdOf } from "./test-files";

const DELIVERY = "delivery-2026-12-03-1000.zip";
const FILE = "20261203_EPCC001.json";
const FIRST = "CC_01500_190318_01004_MD_16116";
const SECOND = "CC_02100_190211_02999_MD_20001";

// Manifeste fictif, de la forme de celui de Condorcet.
function manifest(overrides: Record<string, unknown> = {}) {
  return {
    schema_version: "1.0",
    hash: "0123456789abcdef0123456789abcdef01234567",
    delivery_id: "20261203_EPCC001",
    created_at: "2026-12-03",
    record_count: 2,
    index: { [FIRST]: "publish", [SECOND]: "publish" },
    ...overrides,
  };
}

function check(value: unknown, notebooks = [FIRST, SECOND]) {
  return checkManifest(
    DELIVERY,
    [{ entryName: FILE, text: JSON.stringify(value) }],
    notebooks.map(notebookIdOf),
  );
}

describe("checkManifest, présence", () => {
  it("accepte un manifeste qui annonce exactement les dossiers du ZIP", () => {
    expect(check(manifest())).toEqual([]);
    expect(check(manifest({ hash: undefined }))).toEqual([]);
  });

  it("exige un manifeste", () => {
    expect(checkManifest(DELIVERY, [], [])).toEqual([
      {
        file: DELIVERY,
        code: "missing-manifest",
        message: `${DELIVERY} range les cahiers dans des dossiers, mais sa racine ne contient pas de manifeste .json.`,
      },
    ]);
  });

  it("refuse plusieurs JSON à la racine", () => {
    const files = [
      { entryName: FILE, text: "{}" },
      { entryName: `${FIRST}.json`, text: "{}" },
    ];
    expect(checkManifest(DELIVERY, files, [])).toEqual([
      {
        file: DELIVERY,
        code: "multiple-manifests",
        message: `La racine de ${DELIVERY} contient plusieurs JSON (${FILE}, ${FIRST}.json) : elle n'admet que le manifeste, chaque cahier va dans son dossier <id_cahier>/.`,
      },
    ]);
  });

  it("ne signale rien de plus pour un manifeste illisible, déjà signalé", () => {
    expect(
      checkManifest(DELIVERY, [{ entryName: FILE, text: null }], []),
    ).toEqual([]);
  });
});

describe("checkManifest, format", () => {
  it("refuse un JSON invalide", () => {
    const [error] = checkManifest(
      DELIVERY,
      [{ entryName: FILE, text: "{" }],
      [],
    );
    expect(error).toMatchObject({ file: FILE, code: "invalid-json" });
    expect(error.message).toMatch(
      /^20261203_EPCC001\.json n'est pas un JSON valide \(/,
    );
  });

  it("applique le schéma : champs obligatoires, types, champs inconnus", () => {
    const value = manifest({
      delivery_id: undefined,
      record_count: 0,
      index: { [FIRST]: 1 },
      extra: true,
    });
    expect(check(value)).toEqual([
      {
        file: FILE,
        code: "missing-field",
        message: "Champ obligatoire manquant : delivery_id.",
      },
      {
        file: FILE,
        code: "unknown-field",
        message: "Champ non prévu par le format : extra.",
      },
      {
        file: FILE,
        code: "invalid-field",
        message: "Le champ record_count doit être supérieur ou égal à 1.",
      },
      {
        file: FILE,
        code: "invalid-field",
        message: `Le champ index.${FIRST} doit être de type texte.`,
      },
    ]);
  });
});

describe("checkManifest, index", () => {
  it("compare record_count au nombre d'entrées de l'index", () => {
    expect(check(manifest({ record_count: 3 }))).toEqual([
      {
        file: FILE,
        code: "record-count-mismatch",
        message: `${FILE} annonce 3 cahier(s) dans record_count, mais son index en liste 2.`,
      },
    ]);
  });

  it("signale un cahier annoncé sans dossier, et un dossier hors de l'index", () => {
    const third = "CC_03000_190301_03001_MD_30001";
    expect(check(manifest(), [FIRST, third])).toEqual([
      {
        notebook: SECOND,
        file: FILE,
        code: "indexed-notebook-missing",
        message: `${FILE} annonce le cahier ${SECOND}, mais le ZIP n'a aucun dossier ${SECOND}/ qui le contienne.`,
      },
      {
        notebook: third,
        file: FILE,
        code: "notebook-not-indexed",
        message: `Le dossier ${third}/ n'est pas dans l'index de ${FILE} : l'y ajouter ou le retirer du ZIP.`,
      },
    ]);
  });

  it("n'accepte que l'action publish", () => {
    const index = { [FIRST]: "publish", [SECOND]: "withdraw" };
    expect(check(manifest({ index }))).toEqual([
      {
        notebook: SECOND,
        file: FILE,
        code: "unsupported-action",
        message: `${FILE} demande « withdraw » pour le cahier ${SECOND} : seule l'action « publish » est prise en charge pour l'instant.`,
      },
    ]);
  });
});
