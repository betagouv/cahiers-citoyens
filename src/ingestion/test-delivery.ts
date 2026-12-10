import { jpegBytes, pngBytes } from "./test-images";
import { EXAMPLE_ID, exampleNotebook } from "./test-notebook";
import { type TestEntry, zipBuffer } from "./test-zip";

// Manifeste fictif d'un dépôt en dossiers qui ne contient que l'exemple.
function exampleManifest(): TestEntry {
  return {
    name: "20261203_EPCC001.json",
    compress: true,
    bytes: JSON.stringify({
      schema_version: "1.0",
      delivery_id: "20261203_EPCC001",
      created_at: "2026-12-03",
      record_count: 1,
      index: { [EXAMPLE_ID]: "publish" },
    }),
  };
}

// ZIP d'un dépôt de test : l'exemple du protocole, page 1 en JPEG nommé
// `.png`, page 3 en vrai PNG. Changer la commune change l'empreinte.
export function exampleDeliveryZip(
  municipality = "Exempleville",
  layout: "flat" | "folders" = "flat",
): Promise<Buffer> {
  const notebook = exampleNotebook();
  notebook.metadonnees.commune = municipality;
  const folder = layout === "folders" ? `${EXAMPLE_ID}/` : "";
  return zipBuffer([
    ...(layout === "folders" ? [exampleManifest()] : []),
    {
      name: `${folder}${EXAMPLE_ID}.json`,
      bytes: JSON.stringify(notebook),
      compress: true,
    },
    { name: `${folder}${EXAMPLE_ID}_1.png`, bytes: jpegBytes(2484, 3507) },
    { name: `${folder}${EXAMPLE_ID}_3.png`, bytes: pngBytes(2484, 3507) },
  ]);
}
