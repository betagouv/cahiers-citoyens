import { deserialize, serialize } from "node:v8";

// Copie de tout ce que contient `indexedDB` (bases, schéma et
// enregistrements), pour le recréer dans un autre processus. Les valeurs
// restent telles que stockées : l'appareil de chiffrement les chiffre déjà.

interface IndexCopy {
  name: string;
  keyPath: string | string[];
  unique: boolean;
  multiEntry: boolean;
}

interface StoreCopy {
  name: string;
  keyPath: string | string[] | null;
  autoIncrement: boolean;
  indexes: IndexCopy[];
  keys: IDBValidKey[];
  values: unknown[];
}

interface DatabaseCopy {
  name: string;
  version: number;
  stores: StoreCopy[];
}

function settle<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function complete(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    // Une requête en échec annule la transaction, qui porte alors l'erreur.
    transaction.onabort = () => reject(transaction.error);
  });
}

async function copyStore(store: IDBObjectStore): Promise<StoreCopy> {
  return {
    name: store.name,
    keyPath: store.keyPath,
    autoIncrement: store.autoIncrement,
    indexes: [...store.indexNames].map((name) => {
      const { keyPath, unique, multiEntry } = store.index(name);
      return { name, keyPath, unique, multiEntry };
    }),
    keys: await settle(store.getAllKeys()),
    values: await settle(store.getAll()),
  };
}

async function copyDatabase(name: string): Promise<DatabaseCopy> {
  const db = await settle(indexedDB.open(name));
  try {
    const names = [...db.objectStoreNames];
    const transaction = db.transaction(names, "readonly");
    const stores = await Promise.all(
      names.map((store) => copyStore(transaction.objectStore(store))),
    );
    return { name, version: db.version, stores };
  } finally {
    db.close();
  }
}

export async function dumpIndexedDb(): Promise<Uint8Array> {
  const names = (await indexedDB.databases())
    .map(({ name }) => name)
    .filter((name) => typeof name === "string");
  return serialize(await Promise.all(names.map(copyDatabase)));
}

function createSchema(db: IDBDatabase, stores: StoreCopy[]): void {
  for (const { name, keyPath, autoIncrement, indexes } of stores) {
    const store = db.createObjectStore(name, { keyPath, autoIncrement });
    for (const index of indexes) {
      store.createIndex(index.name, index.keyPath, index);
    }
  }
}

async function restoreDatabase({
  name,
  version,
  stores,
}: DatabaseCopy): Promise<void> {
  const opening = indexedDB.open(name, version);
  opening.onupgradeneeded = () => createSchema(opening.result, stores);
  const db = await settle(opening);
  try {
    const transaction = db.transaction(
      stores.map((store) => store.name),
      "readwrite",
    );
    for (const { name: storeName, keyPath, keys, values } of stores) {
      const store = transaction.objectStore(storeName);
      // Une clé en ligne se relit dans la valeur ; une clé hors ligne se
      // passe à part.
      values.forEach((value, n) =>
        keyPath === null ? store.put(value, keys[n]) : store.put(value),
      );
    }
    await complete(transaction);
  } finally {
    db.close();
  }
}

function isDatabaseCopy(value: unknown): value is DatabaseCopy {
  return (
    typeof value === "object" &&
    value !== null &&
    "name" in value &&
    typeof value.name === "string" &&
    "version" in value &&
    typeof value.version === "number" &&
    "stores" in value &&
    Array.isArray(value.stores)
  );
}

// À appeler avant d'ouvrir une base : une base déjà ouverte garderait son
// contenu en mémoire.
export async function restoreIndexedDb(bytes: Uint8Array): Promise<void> {
  const copies: unknown = deserialize(bytes);
  if (!Array.isArray(copies) || !copies.every(isDatabaseCopy)) {
    throw new Error("Instantané de l'appareil illisible");
  }
  for (const copy of copies) await restoreDatabase(copy);
}
