import { type EntryHeader, isDirectory, rejectedEntry } from "./entry-name";
import { entryKind, type NotebookEntryKind } from "./entry-kind";
import type { IngestError } from "./errors";
import type { NotebookId } from "./notebook-id";

// `flat` : tous les fichiers à la racine. `folders` : un manifeste à la
// racine et un dossier `<id_cahier>/` par cahier. `misplaced` liste les
// cahiers dont une image est quand même à la racine : leur JSON de la racine
// n'est pas un manifeste.
export type Layout =
  { kind: "flat" } | { kind: "folders"; misplaced: ReadonlySet<string> };

export type Placement =
  | { kind: "notebook"; file: NotebookEntryKind }
  | { kind: "manifest" }
  | { kind: "skipped" }
  | { kind: "rejected"; error: IngestError };

export function detectLayout(names: readonly string[]): Layout {
  if (!names.some((name) => name.includes("/"))) {
    return { kind: "flat" };
  }
  const misplaced = new Set<string>();
  for (const name of names) {
    const file = entryKind(name);
    if (file.kind === "image") misplaced.add(file.id);
  }
  return { kind: "folders", misplaced };
}

function rejected(error: IngestError): Placement {
  return { kind: "rejected", error };
}

function fromKind(name: string, folder: string | null): Placement {
  const file = entryKind(name.slice(name.lastIndexOf("/") + 1));
  if (file.kind === "rejected") {
    return rejected({ ...file.error, file: name });
  }
  if (folder !== null && file.id !== folder) {
    return rejected({
      notebook: file.id,
      file: name,
      code: "wrong-folder",
      message: `${name} appartient au cahier ${file.id} : le ranger dans le dossier ${file.id}/.`,
    });
  }
  return { kind: "notebook", file };
}

function mixedLayout(name: string, id: NotebookId): Placement {
  return rejected({
    notebook: id,
    file: name,
    code: "mixed-layout",
    message: `Le ZIP mélange les deux rangements : ${name} est à la racine alors que d'autres fichiers sont dans des dossiers. Tout mettre à la racine, ou chaque cahier dans son dossier ${id}/ avec un manifeste.`,
  });
}

function placeAtRoot(name: string, misplaced: ReadonlySet<string>): Placement {
  const file = entryKind(name);
  switch (file.kind) {
    case "json":
      return misplaced.has(file.id)
        ? mixedLayout(name, file.id)
        : { kind: "manifest" };
    case "image":
      return mixedLayout(name, file.id);
    case "rejected":
      return name.endsWith(".json")
        ? { kind: "manifest" }
        : rejected({
            file: name,
            code: "unlisted-file",
            message: `Fichier en trop : ${name}. Quand les cahiers sont rangés dans des dossiers, la racine du ZIP ne contient que le manifeste .json.`,
          });
  }
}

function tooDeep(name: string): Placement {
  return rejected(
    rejectedEntry(
      name,
      "nested-entry",
      "un seul niveau de dossier est admis, <id_cahier>/<fichier>",
    ),
  );
}

function placeInFolders(
  header: EntryHeader,
  misplaced: ReadonlySet<string>,
): Placement {
  const { name } = header;
  if (isDirectory(header)) {
    return name.replace(/\/$/, "").includes("/")
      ? tooDeep(name)
      : { kind: "skipped" };
  }
  const segments = name.split("/");
  switch (segments.length) {
    case 1:
      return placeAtRoot(name, misplaced);
    case 2:
      return fromKind(name, segments[0]);
    default:
      return tooDeep(name);
  }
}

// Range un fichier dont le nom a passé `checkEntryHeader` : cahier,
// manifeste, dossier à ignorer, ou refus.
export function placeEntry(layout: Layout, header: EntryHeader): Placement {
  if (layout.kind === "folders") {
    return placeInFolders(header, layout.misplaced);
  }
  if (isDirectory(header)) {
    return rejected(
      rejectedEntry(
        header.name,
        "nested-entry",
        "le ZIP ne doit contenir aucun dossier",
      ),
    );
  }
  return fromKind(header.name, null);
}
