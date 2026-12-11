import { createDecipheriv, createHash } from "node:crypto";

// D'où viennent les octets d'un fichier posté. Un fichier chiffré (pièce
// jointe Matrix `v2`) se déchiffre par `open` : la clé ne vit que dans cette
// fonction, qu'aucun `JSON.stringify` ne sérialise, donc qu'aucun journal ne
// peut écrire. `rejected` : un fichier chiffré sous une forme refusée, auquel
// l'assistant répond quand même.
export type FileSource =
  | { kind: "plain"; mxcUrl: string }
  | EncryptedFileSource
  | { kind: "rejected"; reason: string };

export interface EncryptedFileSource {
  kind: "encrypted";
  mxcUrl: string;
  // Vérifie l'empreinte du chiffré, puis le déchiffre. Lève une erreur sans
  // contenu ni clé si l'empreinte diffère.
  open(ciphertext: Uint8Array): Uint8Array<ArrayBuffer>;
}

const KEY_BYTES = 32;
const IV_BYTES = 16;
const SHA256_BYTES = 32;

export const INVALID_ENCRYPTED_FILE = "pièce jointe chiffrée invalide";
export const UNSUPPORTED_VERSION =
  "version de pièce jointe chiffrée non prise en charge";
export const INVALID_KEY = "clé de pièce jointe invalide";
export const INVALID_IV = "vecteur d'initialisation invalide";
export const INVALID_HASH = "empreinte SHA-256 absente ou invalide";
export const HASH_MISMATCH = "empreinte SHA-256 différente";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// `Buffer.from(…, "base64")` saute les caractères qu'il ne connaît pas : on
// vérifie l'alphabet avant de décoder, puis la longueur décodée.
function decode(
  value: unknown,
  alphabet: RegExp,
  bytes: number,
): Buffer | undefined {
  if (typeof value !== "string" || !alphabet.test(value)) return undefined;
  const decoded = Buffer.from(value, "base64");
  return decoded.length === bytes ? decoded : undefined;
}

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
const BASE64URL = /^[A-Za-z0-9_-]+={0,2}$/;

function parseKey(jwk: unknown): Buffer | undefined {
  if (
    !isRecord(jwk) ||
    jwk.kty !== "oct" ||
    jwk.alg !== "A256CTR" ||
    !Array.isArray(jwk.key_ops) ||
    !jwk.key_ops.includes("encrypt") ||
    !jwk.key_ops.includes("decrypt")
  ) {
    return undefined;
  }
  return decode(jwk.k, BASE64URL, KEY_BYTES);
}

function opener(
  key: Buffer,
  iv: Buffer,
  sha256: Buffer,
): EncryptedFileSource["open"] {
  return (ciphertext) => {
    if (!createHash("sha256").update(ciphertext).digest().equals(sha256)) {
      throw new Error(HASH_MISMATCH);
    }
    const decipher = createDecipheriv("aes-256-ctr", key, iv);
    return new Uint8Array(
      Buffer.concat([decipher.update(ciphertext), decipher.final()]),
    );
  };
}

function parseEncryptedFile(file: Record<string, unknown>): FileSource {
  if (typeof file.url !== "string") {
    return { kind: "rejected", reason: INVALID_ENCRYPTED_FILE };
  }
  if (file.v !== "v2") return { kind: "rejected", reason: UNSUPPORTED_VERSION };
  const key = parseKey(file.key);
  if (key === undefined) return { kind: "rejected", reason: INVALID_KEY };
  const iv = decode(file.iv, BASE64, IV_BYTES);
  if (iv === undefined) return { kind: "rejected", reason: INVALID_IV };
  const sha256 = decode(
    isRecord(file.hashes) ? file.hashes.sha256 : undefined,
    BASE64,
    SHA256_BYTES,
  );
  if (sha256 === undefined) return { kind: "rejected", reason: INVALID_HASH };
  return { kind: "encrypted", mxcUrl: file.url, open: opener(key, iv, sha256) };
}

// Le contenu d'un `m.file` : `file` dans un salon chiffré, `url` sinon.
// `undefined` quand il ne porte ni l'un ni l'autre.
export function parseFileSource(
  content: Record<string, unknown>,
): FileSource | undefined {
  if (content.file !== undefined) {
    return isRecord(content.file)
      ? parseEncryptedFile(content.file)
      : { kind: "rejected", reason: INVALID_ENCRYPTED_FILE };
  }
  return typeof content.url === "string"
    ? { kind: "plain", mxcUrl: content.url }
    : undefined;
}
