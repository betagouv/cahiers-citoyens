import { type ArchiveEntry, forEachEntry } from "./archive";
import { checkManifest, type ManifestFile } from "./delivery-manifest";
import { checkEntryHeader, printableName } from "./entry-name";
import type { NotebookEntryKind } from "./entry-kind";
import { detectLayout, type Layout, placeEntry } from "./entry-placement";
import { errorMessage } from "./error-message";
import type { IngestError } from "./errors";
import { digestImage, type ImageDigest } from "./image-digest";
import { JSON_SIZE_LIMIT, readJsonText } from "./json-text";
import type { NotebookId } from "./notebook-id";

// `text` et `digest` valent `null` quand le fichier n'a pas pu être lu :
// l'erreur est déjà signalée, il compte quand même comme présent.
export interface JsonFile {
  entryName: string;
  text: string | null;
}

export interface ImageFile {
  entryName: string;
  page: number;
  digest: ImageDigest | null;
}

export interface NotebookFiles {
  id: NotebookId;
  json: JsonFile | null;
  images: ImageFile[];
}

export interface ArchiveContents {
  errors: IngestError[];
  // Dans l'ordre où chaque cahier apparaît dans le ZIP.
  notebooks: NotebookFiles[];
}

const MEBIBYTE = 1024 * 1024;

interface Collected {
  errors: IngestError[];
  notebooks: Map<NotebookId, NotebookFiles>;
  manifests: ManifestFile[];
  seen: Set<string>;
}

// `notebook` vaut `undefined` pour le manifeste.
function entryError(
  entry: ArchiveEntry,
  notebook: NotebookId | undefined,
  code: IngestError["code"],
  message: string,
): IngestError {
  return { notebook, file: entry.name, code, message };
}

async function readJson(
  entry: ArchiveEntry,
  notebook: NotebookId | undefined,
  errors: IngestError[],
): Promise<string | null> {
  const result = await readJsonText(await entry.open(), entry.uncompressedSize);
  if (result.ok) {
    return result.text;
  }
  errors.push(
    result.reason === "too-large"
      ? entryError(
          entry,
          notebook,
          "json-too-large",
          `${entry.name} dépasse ${JSON_SIZE_LIMIT / MEBIBYTE} Mo.`,
        )
      : entryError(
          entry,
          notebook,
          "invalid-json",
          `${entry.name} n'est pas encodé en UTF-8.`,
        ),
  );
  return null;
}

// Lit un fichier avec `read`. `null` si la lecture échoue.
async function readGuarded<T>(
  entry: ArchiveEntry,
  notebook: NotebookId | undefined,
  errors: IngestError[],
  read: () => Promise<T | null>,
): Promise<T | null> {
  if (!entry.readable) {
    errors.push(
      entryError(
        entry,
        notebook,
        "unsupported-entry",
        `${entry.name} est chiffré ou compressé autrement qu'en Deflate.`,
      ),
    );
    return null;
  }
  try {
    return await read();
  } catch (error) {
    errors.push(
      entryError(
        entry,
        notebook,
        "corrupt-entry",
        `${entry.name} ne s'extrait pas sans erreur (${errorMessage(error)}).`,
      ),
    );
    return null;
  }
}

function filesOf(
  notebooks: Map<NotebookId, NotebookFiles>,
  id: NotebookId,
): NotebookFiles {
  const existing = notebooks.get(id);
  if (existing !== undefined) {
    return existing;
  }
  const created: NotebookFiles = { id, json: null, images: [] };
  notebooks.set(id, created);
  return created;
}

function headerError(
  entry: ArchiveEntry,
  seen: Set<string>,
): IngestError | null {
  if (seen.has(entry.name)) {
    const file = printableName(entry.name);
    return {
      file,
      code: "duplicate-entry",
      message: `${file} apparaît plusieurs fois dans le ZIP.`,
    };
  }
  seen.add(entry.name);
  return checkEntryHeader(entry);
}

async function addNotebookFile(
  { errors, notebooks }: Collected,
  entry: ArchiveEntry,
  kind: NotebookEntryKind,
): Promise<void> {
  if (kind.kind === "json") {
    const text = await readGuarded(entry, kind.id, errors, () =>
      readJson(entry, kind.id, errors),
    );
    filesOf(notebooks, kind.id).json = { entryName: entry.name, text };
    return;
  }
  const digest = await readGuarded(entry, kind.id, errors, async () =>
    digestImage(await entry.open()),
  );
  filesOf(notebooks, kind.id).images.push({
    entryName: entry.name,
    page: kind.page,
    digest,
  });
}

async function addManifest(
  { errors, manifests }: Collected,
  entry: ArchiveEntry,
): Promise<void> {
  const text = await readGuarded(entry, undefined, errors, () =>
    readJson(entry, undefined, errors),
  );
  manifests.push({ entryName: entry.name, text });
}

async function visit(
  collected: Collected,
  layout: Layout,
  entry: ArchiveEntry,
): Promise<void> {
  const header = headerError(entry, collected.seen);
  if (header !== null) {
    collected.errors.push(header);
    return;
  }
  const placement = placeEntry(layout, entry);
  switch (placement.kind) {
    case "skipped":
      return;
    case "rejected":
      collected.errors.push(placement.error);
      return;
    case "manifest":
      return addManifest(collected, entry);
    case "notebook":
      return addNotebookFile(collected, entry, placement.file);
  }
}

// Un nom refusé (`..`, chemin absolu…) ne décide pas du rangement.
async function safeNames(path: string): Promise<string[]> {
  const names: string[] = [];
  await forEachEntry(path, async (entry) => {
    if (checkEntryHeader(entry) === null) names.push(entry.name);
  });
  return names;
}

// Parcourt le ZIP deux fois : la liste des noms donne le rangement (à plat
// ou en dossiers), puis chaque nom est contrôlé, chaque JSON lu et chaque
// image hachée, et les fichiers sont rangés par cahier.
export async function readArchiveContents(
  path: string,
  deliveryName: string,
): Promise<ArchiveContents> {
  const collected: Collected = {
    errors: [],
    notebooks: new Map(),
    manifests: [],
    seen: new Set(),
  };
  const { errors, notebooks } = collected;
  try {
    const layout = detectLayout(await safeNames(path));
    await forEachEntry(path, (entry) => visit(collected, layout, entry));
    if (layout.kind === "folders") {
      errors.push(
        ...checkManifest(deliveryName, collected.manifests, [
          ...notebooks.keys(),
        ]),
      );
    }
  } catch (error) {
    errors.push({
      file: deliveryName,
      code: "unreadable-archive",
      message: `${deliveryName} n'est pas un ZIP lisible (${errorMessage(error)}).`,
    });
  }
  return { errors, notebooks: [...notebooks.values()] };
}
