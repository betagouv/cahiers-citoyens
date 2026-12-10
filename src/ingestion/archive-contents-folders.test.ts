import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type ArchiveContents, readArchiveContents } from "./archive-contents";
import { jpegBytes, pngBytes } from "./test-images";
import { type TempDir, type TestEntry, tempDir, zipBuffer } from "./test-zip";

const NAME = "delivery-2026-12-03-1000.zip";
const MANIFEST = "20261203_EPCC001.json";
const FIRST = "CC_01500_190318_01004_MD_16116";
const SECOND = "CC_02100_190211_02999_MD_20001";

let dir: TempDir;
let count = 0;

beforeAll(async () => {
  dir = await tempDir("archive-contents-folders-");
});

afterAll(async () => {
  await dir.remove();
});

async function read(entries: TestEntry[]): Promise<ArchiveContents> {
  count += 1;
  const path = await dir.write(`${count}.zip`, await zipBuffer(entries));
  return readArchiveContents(path, NAME);
}

function manifest(ids = [FIRST, SECOND]): TestEntry {
  return {
    name: MANIFEST,
    compress: true,
    bytes: JSON.stringify({
      schema_version: "1.0",
      hash: "0123456789abcdef0123456789abcdef01234567",
      delivery_id: "20261203_EPCC001",
      created_at: "2026-12-03",
      record_count: ids.length,
      index: Object.fromEntries(ids.map((id) => [id, "publish"])),
    }),
  };
}

// Fichiers à plat des deux cahiers fictifs.
function flatEntries(): TestEntry[] {
  return [
    { name: `${FIRST}.json`, bytes: '{"id":1}', compress: true },
    { name: `${FIRST}_1.png`, bytes: jpegBytes(10, 20) },
    { name: `${FIRST}_3.png`, bytes: pngBytes(3, 4) },
    { name: `${SECOND}.json`, bytes: '{"id":2}', compress: true },
    { name: `${SECOND}_1.jpg`, bytes: jpegBytes(5, 6) },
  ];
}

function inFolder(entry: TestEntry): TestEntry {
  const id = entry.name.startsWith(FIRST) ? FIRST : SECOND;
  return { ...entry, name: `${id}/${entry.name}` };
}

function codes(contents: ArchiveContents) {
  return contents.errors.map(({ code, file }) => ({ code, file }));
}

function withoutFolders({ notebooks }: ArchiveContents) {
  return notebooks.map((notebook) => ({
    ...notebook,
    json: notebook.json && {
      ...notebook.json,
      entryName: notebook.json.entryName.replace(/^.*\//, ""),
    },
    images: notebook.images.map((image) => ({
      ...image,
      entryName: image.entryName.replace(/^.*\//, ""),
    })),
  }));
}

describe("readArchiveContents, dépôt rangé en dossiers", () => {
  it("lit les mêmes cahiers qu'à plat, sous leur chemin dans le ZIP", async () => {
    const flat = await read(flatEntries());
    const folders = await read([
      manifest(),
      { name: `${FIRST}/`, bytes: "", directory: true },
      { name: `${SECOND}/`, bytes: "", directory: true },
      ...flatEntries().map(inFolder),
    ]);
    expect(flat.errors).toEqual([]);
    expect(folders.errors).toEqual([]);
    expect(withoutFolders(folders)).toEqual(flat.notebooks);
    expect(
      folders.notebooks[0].images.map(({ entryName }) => entryName),
    ).toEqual([`${FIRST}/${FIRST}_1.png`, `${FIRST}/${FIRST}_3.png`]);
  });

  it("exige le manifeste", async () => {
    const contents = await read(flatEntries().map(inFolder));
    expect(codes(contents)).toEqual([{ code: "missing-manifest", file: NAME }]);
  });

  it("refuse deux JSON à la racine", async () => {
    const contents = await read([
      manifest(),
      { name: "autre.json", bytes: "{}" },
      ...flatEntries().map(inFolder),
    ]);
    expect(codes(contents)).toEqual([
      { code: "multiple-manifests", file: NAME },
    ]);
  });

  it("confronte l'index du manifeste aux dossiers présents", async () => {
    const contents = await read([
      manifest([FIRST, "CC_09000_190301_09001_MD_90001"]),
      ...flatEntries().map(inFolder),
    ]);
    expect(
      contents.errors.map(({ code, notebook }) => ({ code, notebook })),
    ).toEqual([
      {
        code: "indexed-notebook-missing",
        notebook: "CC_09000_190301_09001_MD_90001",
      },
      { code: "notebook-not-indexed", notebook: SECOND },
    ]);
  });

  it("refuse un fichier mal rangé, trop profond, ou à la racine", async () => {
    const contents = await read([
      manifest([FIRST]),
      { name: `${FIRST}/${FIRST}.json`, bytes: "{}" },
      { name: `${FIRST}/${SECOND}_1.jpg`, bytes: jpegBytes(5, 6) },
      { name: `${FIRST}/scans/${FIRST}_1.png`, bytes: jpegBytes(10, 20) },
      { name: `${FIRST}_3.png`, bytes: pngBytes(3, 4) },
    ]);
    expect(codes(contents)).toEqual([
      { code: "wrong-folder", file: `${FIRST}/${SECOND}_1.jpg` },
      { code: "nested-entry", file: `${FIRST}/scans/${FIRST}_1.png` },
      { code: "mixed-layout", file: `${FIRST}_3.png` },
    ]);
    expect(contents.notebooks.map(({ id }) => id)).toEqual([FIRST]);
  });

  it("garde les contrôles de chemin et de doublon", async () => {
    const contents = await read([
      manifest([FIRST]),
      { name: `${FIRST}/../escape.json`, bytes: "{}" },
      { name: `${FIRST}/${FIRST}.json`, bytes: "{}" },
      { name: `${FIRST}/${FIRST}.json`, bytes: "{}" },
      { name: `${FIRST}/${FIRST}_1.png`, bytes: "cible", mode: 0o120777 },
    ]);
    expect(codes(contents)).toEqual([
      { code: "invalid-entry-name", file: `${FIRST}/../escape.json` },
      { code: "duplicate-entry", file: `${FIRST}/${FIRST}.json` },
      { code: "symlink-entry", file: `${FIRST}/${FIRST}_1.png` },
    ]);
  });

  it("signale un manifeste illisible une seule fois", async () => {
    const contents = await read([
      { name: MANIFEST, bytes: Buffer.from([0x7b, 0xe9, 0x7d]) },
      { name: `${FIRST}/${FIRST}.json`, bytes: "{}" },
    ]);
    expect(contents.errors).toEqual([
      {
        file: MANIFEST,
        code: "invalid-json",
        message: `${MANIFEST} n'est pas encodé en UTF-8.`,
      },
    ]);
  });
});
