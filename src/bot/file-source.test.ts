import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  type FileSource,
  HASH_MISMATCH,
  INVALID_ENCRYPTED_FILE,
  INVALID_HASH,
  INVALID_IV,
  INVALID_KEY,
  UNSUPPORTED_VERSION,
  parseFileSource,
} from "./file-source";
import { type ElementFile, encryptLikeElement } from "./test-encrypted-file";

const MXC = "mxc://matrix.test/chiffre";
const PLAINTEXT = new TextEncoder().encode(
  "PK\u0003\u0004 cahiers de novembre",
);

function encrypted(source: FileSource | undefined) {
  if (source?.kind !== "encrypted") throw new Error(`reçu ${source?.kind}`);
  return source;
}

function sample() {
  return encryptLikeElement(PLAINTEXT, MXC);
}

describe("parseFileSource", () => {
  it("lit l'adresse d'un fichier en clair", () => {
    expect(parseFileSource({ url: "mxc://matrix.test/AbC123" })).toEqual({
      kind: "plain",
      mxcUrl: "mxc://matrix.test/AbC123",
    });
  });

  it("ne lit rien d'un contenu sans `url` ni `file`", () => {
    expect(parseFileSource({ url: 3 })).toBeUndefined();
  });

  it("déchiffre un fichier chiffré comme Element, empreinte vérifiée", () => {
    const { ciphertext, file } = sample();

    const source = encrypted(parseFileSource({ file }));

    expect(source.mxcUrl).toBe(MXC);
    expect(source.open(ciphertext)).toEqual(PLAINTEXT);
  });

  it("accepte l'IV et l'empreinte en base64 avec remplissage", () => {
    const { ciphertext, file } = sample();
    const padded = {
      ...file,
      iv: `${file.iv}==`,
      hashes: { sha256: `${file.hashes.sha256}=` },
    };

    expect(
      encrypted(parseFileSource({ file: padded })).open(ciphertext),
    ).toEqual(PLAINTEXT);
  });

  it("refuse un chiffré modifié, sans rien déchiffrer", () => {
    const { ciphertext, file } = sample();
    ciphertext[0] ^= 1;

    expect(() => encrypted(parseFileSource({ file })).open(ciphertext)).toThrow(
      new Error(HASH_MISMATCH),
    );
  });

  // L'empreinte ne couvre que le chiffré : une autre clé valide donne
  // d'autres octets, que l'ingestion refuse comme un ZIP illisible. La clé
  // vient de l'événement, que Megolm authentifie.
  it("avec une autre clé, rend d'autres octets", () => {
    const { ciphertext, file } = sample();
    const other = {
      ...file,
      key: { ...file.key, k: randomBytes(32).toString("base64url") },
    };

    expect(
      encrypted(parseFileSource({ file: other })).open(ciphertext),
    ).not.toEqual(PLAINTEXT);
  });

  it("ne sérialise jamais la clé", () => {
    const { file } = sample();

    const json = JSON.stringify(parseFileSource({ file }));

    expect(json).toBe(JSON.stringify({ kind: "encrypted", mxcUrl: MXC }));
    expect(json).not.toContain(file.key.k);
  });

  it.each<[string, (file: ElementFile) => unknown, string]>([
    [
      "un `file` qui n'est pas un objet",
      () => "mxc://x",
      INVALID_ENCRYPTED_FILE,
    ],
    ["sans adresse", (f) => ({ ...f, url: undefined }), INVALID_ENCRYPTED_FILE],
    ["en version v1", (f) => ({ ...f, v: "v1" }), UNSUPPORTED_VERSION],
    ["sans version", (f) => ({ ...f, v: undefined }), UNSUPPORTED_VERSION],
    ["sans clé", (f) => ({ ...f, key: undefined }), INVALID_KEY],
    [
      "une clé d'un autre algorithme",
      (f) => ({ ...f, key: { ...f.key, alg: "A128CTR" } }),
      INVALID_KEY,
    ],
    [
      "une clé d'un autre type",
      (f) => ({ ...f, key: { ...f.key, kty: "RSA" } }),
      INVALID_KEY,
    ],
    [
      "une clé sans `decrypt`",
      (f) => ({ ...f, key: { ...f.key, key_ops: ["encrypt"] } }),
      INVALID_KEY,
    ],
    [
      "une clé sans `encrypt`",
      (f) => ({ ...f, key: { ...f.key, key_ops: ["decrypt"] } }),
      INVALID_KEY,
    ],
    [
      "une clé sans `key_ops`",
      (f) => ({ ...f, key: { ...f.key, key_ops: "decrypt" } }),
      INVALID_KEY,
    ],
    [
      "une clé de 16 octets",
      (f) => ({
        ...f,
        key: { ...f.key, k: randomBytes(16).toString("base64url") },
      }),
      INVALID_KEY,
    ],
    [
      "une clé hors de l'alphabet base64url",
      (f) => ({ ...f, key: { ...f.key, k: `${"A".repeat(42)}*+` } }),
      INVALID_KEY,
    ],
    ["sans IV", (f) => ({ ...f, iv: undefined }), INVALID_IV],
    ["un IV de 8 octets", (f) => ({ ...f, iv: "AAAAAAAAAAA" }), INVALID_IV],
    ["sans empreinte", (f) => ({ ...f, hashes: undefined }), INVALID_HASH],
    [
      "une empreinte tronquée",
      (f) => ({ ...f, hashes: { sha256: "AAAA" } }),
      INVALID_HASH,
    ],
  ])("refuse %s", (_, change, reason) => {
    const { file } = sample();

    expect(parseFileSource({ file: change(file) })).toEqual({
      kind: "rejected",
      reason,
    });
  });
});
