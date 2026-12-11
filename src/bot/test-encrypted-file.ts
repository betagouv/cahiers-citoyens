import { createCipheriv, createHash, randomBytes } from "node:crypto";

// Le `file` d'un `m.file` chiffré, tel qu'Element l'écrit.
export interface ElementFile {
  v: string;
  url: string;
  key: {
    kty: string;
    alg: string;
    ext: boolean;
    key_ops: string[];
    k: string;
  };
  iv: string;
  hashes: { sha256: string };
}

function unpadded(bytes: Buffer, encoding: "base64" | "base64url"): string {
  return bytes.toString(encoding).replace(/=+$/, "");
}

// Chiffre un fichier comme Element avant de le téléverser : clé AES-256 et
// IV tirés au hasard (les 8 derniers octets de l'IV à zéro, le compteur),
// AES-CTR, empreinte SHA-256 du chiffré. Rend le chiffré à servir et le
// `file` du `m.file`.
export function encryptLikeElement(
  plaintext: Uint8Array,
  mxcUrl: string,
): { ciphertext: Uint8Array<ArrayBuffer>; file: ElementFile } {
  const key = randomBytes(32);
  const iv = Buffer.concat([randomBytes(8), Buffer.alloc(8)]);
  const cipher = createCipheriv("aes-256-ctr", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return {
    ciphertext: new Uint8Array(ciphertext),
    file: {
      v: "v2",
      url: mxcUrl,
      key: {
        kty: "oct",
        alg: "A256CTR",
        ext: true,
        key_ops: ["encrypt", "decrypt"],
        k: unpadded(key, "base64url"),
      },
      iv: unpadded(iv, "base64"),
      hashes: {
        sha256: unpadded(
          createHash("sha256").update(ciphertext).digest(),
          "base64",
        ),
      },
    },
  };
}
