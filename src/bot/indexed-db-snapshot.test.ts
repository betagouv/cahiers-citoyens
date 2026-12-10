import { IDBFactory } from "fake-indexeddb";
import { serialize } from "node:v8";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { dumpIndexedDb, restoreIndexedDb } from "./indexed-db-snapshot";

function settle<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// Une base `cles` en version 2 : un magasin à clé en ligne avec un index
// unique, un autre à clé hors ligne.
async function createKeys(accountId = 1): Promise<void> {
  const opening = indexedDB.open("cles", 2);
  opening.onupgradeneeded = () => {
    const db = opening.result;
    db.createObjectStore("comptes", { keyPath: "id" }).createIndex(
      "par-nom",
      "nom",
      { unique: true },
    );
    db.createObjectStore("valeurs");
  };
  const db = await settle(opening);
  const transaction = db.transaction(["comptes", "valeurs"], "readwrite");
  transaction.objectStore("comptes").put({ id: accountId, nom: "doli" });
  transaction.objectStore("valeurs").put(new Uint8Array([1, 2, 3]), "graine");
  await new Promise((resolve) => {
    transaction.oncomplete = resolve;
  });
  db.close();
}

async function readKeys(): Promise<unknown[]> {
  const db = await settle(indexedDB.open("cles"));
  const transaction = db.transaction(["comptes", "valeurs"]);
  const read = await Promise.all([
    db.version,
    settle(transaction.objectStore("comptes").index("par-nom").get("doli")),
    settle(transaction.objectStore("valeurs").get("graine")),
  ]);
  db.close();
  return read;
}

function restartProcess(): void {
  vi.stubGlobal("indexedDB", new IDBFactory());
}

beforeEach(restartProcess);

describe("dumpIndexedDb puis restoreIndexedDb", () => {
  it("recréent dans un autre processus les bases, leurs index et leurs valeurs", async () => {
    await createKeys();
    const snapshot = await dumpIndexedDb();

    restartProcess();
    await restoreIndexedDb(snapshot);

    await expect(readKeys()).resolves.toEqual([
      2,
      { id: 1, nom: "doli" },
      new Uint8Array([1, 2, 3]),
    ]);
  });

  it("refusent un instantané qui n'en est pas un", async () => {
    await expect(
      restoreIndexedDb(serialize([{ nom: "cles" }])),
    ).rejects.toThrow("Instantané de l'appareil illisible");
  });

  it("échouent sur une base plus récente que l'instantané", async () => {
    await createKeys();
    const snapshot = await dumpIndexedDb();
    restartProcess();
    await settle(indexedDB.open("cles", 3));

    await expect(restoreIndexedDb(snapshot)).rejects.toThrow(
      expect.objectContaining({ name: "VersionError" }),
    );
  });

  it("échouent quand un enregistrement contredit un index unique", async () => {
    await createKeys();
    const snapshot = await dumpIndexedDb();
    restartProcess();
    await createKeys(2);

    await expect(restoreIndexedDb(snapshot)).rejects.toThrow(
      expect.objectContaining({ name: "ConstraintError" }),
    );
  });
});
