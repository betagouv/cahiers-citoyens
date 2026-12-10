import Ajv2020 from "ajv/dist/2020";
import type { IngestError } from "./errors";
import type { NotebookId } from "./notebook-id";
import { schemaErrorToPageError } from "./schema-errors";
import manifestSchema from "./schemas/manifest.schema.json";

// Forme du manifeste de Condorcet, telle que la décrit
// `schemas/manifest.schema.json`. `hash` n'est pas vérifié : son calcul
// n'est pas encore documenté.
interface RawManifest {
  schema_version: string;
  hash?: string;
  delivery_id: string;
  created_at: string;
  record_count: number;
  index: Record<string, string>;
}

// Seule action prise en charge ; les retraits viendront quand Condorcet les
// aura documentés.
const PUBLISH = "publish";

const validateManifest = new Ajv2020({ allErrors: true }).compile<RawManifest>(
  manifestSchema,
);

function parseManifest(
  file: string,
  text: string,
): { ok: true; manifest: RawManifest } | { ok: false; errors: IngestError[] } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (error) {
    return {
      ok: false,
      errors: [
        {
          file,
          code: "invalid-json",
          message: `${file} n'est pas un JSON valide (${String(error)}).`,
        },
      ],
    };
  }
  const value = data;
  const valid = validateManifest(value);
  // Ajv remet `errors` à null quand le manifeste est valide.
  const schemaErrors = validateManifest.errors ?? [];
  if (valid) {
    return { ok: true, manifest: value };
  }
  return {
    ok: false,
    errors: schemaErrors.map((error) => {
      const { code, message } = schemaErrorToPageError(error);
      return { file, code, message };
    }),
  };
}

function indexErrors(
  file: string,
  manifest: RawManifest,
  notebooks: readonly NotebookId[],
): IngestError[] {
  const entries = Object.entries(manifest.index);
  const delivered = new Set<string>(notebooks);
  const errors: IngestError[] = [];
  if (manifest.record_count !== entries.length) {
    errors.push({
      file,
      code: "record-count-mismatch",
      message: `${file} annonce ${manifest.record_count} cahier(s) dans record_count, mais son index en liste ${entries.length}.`,
    });
  }
  for (const [id, action] of entries) {
    if (!delivered.has(id)) {
      errors.push({
        notebook: id,
        file,
        code: "indexed-notebook-missing",
        message: `${file} annonce le cahier ${id}, mais le ZIP n'a aucun dossier ${id}/ qui le contienne.`,
      });
    }
    if (action !== PUBLISH) {
      errors.push({
        notebook: id,
        file,
        code: "unsupported-action",
        message: `${file} demande « ${action} » pour le cahier ${id} : seule l'action « ${PUBLISH} » est prise en charge pour l'instant.`,
      });
    }
  }
  for (const id of notebooks) {
    if (!Object.hasOwn(manifest.index, id)) {
      errors.push({
        notebook: id,
        file,
        code: "notebook-not-indexed",
        message: `Le dossier ${id}/ n'est pas dans l'index de ${file} : l'y ajouter ou le retirer du ZIP.`,
      });
    }
  }
  return errors;
}

export interface ManifestFile {
  entryName: string;
  // `null` si le fichier n'a pas pu être lu : l'erreur est déjà signalée.
  text: string | null;
}

// Contrôle le manifeste d'un dépôt rangé en dossiers contre les cahiers
// trouvés dans le ZIP : `manifests` liste les JSON de la racine.
export function checkManifest(
  deliveryName: string,
  manifests: readonly ManifestFile[],
  notebooks: readonly NotebookId[],
): IngestError[] {
  if (manifests.length === 0) {
    return [
      {
        file: deliveryName,
        code: "missing-manifest",
        message: `${deliveryName} range les cahiers dans des dossiers, mais sa racine ne contient pas de manifeste .json.`,
      },
    ];
  }
  if (manifests.length > 1) {
    const names = manifests.map(({ entryName }) => entryName).join(", ");
    return [
      {
        file: deliveryName,
        code: "multiple-manifests",
        message: `La racine de ${deliveryName} contient plusieurs JSON (${names}) : elle n'admet que le manifeste, chaque cahier va dans son dossier <id_cahier>/.`,
      },
    ];
  }
  const [{ entryName, text }] = manifests;
  if (text === null) {
    return [];
  }
  const parsed = parseManifest(entryName, text);
  return parsed.ok
    ? indexErrors(entryName, parsed.manifest, notebooks)
    : parsed.errors;
}
