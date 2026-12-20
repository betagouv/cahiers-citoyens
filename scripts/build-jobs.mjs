import { build } from "esbuild";
import { copyFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

await build({
  entryPoints: {
    ingest: "src/ingestion/job.ts",
    "load-geography": "scripts/load-geography.ts",
    "admin-account": "scripts/admin-account.ts",
    "tchap-bot": "src/bot/main.ts",
  },
  outdir: "dist/jobs",
  outExtension: { ".js": ".mjs" },
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  // Des dépendances CommonJS (yauzl, le SDK S3) appellent `require` sur des
  // modules de Node, qu'un module ESM n'a pas : on le lui fournit.
  banner: {
    js: 'import { createRequire as __createRequire } from "node:module"; const require = __createRequire(import.meta.url);',
  },
  // Les consignes de l'assistant (`src/bot/agent/soul.md`) sont intégrées
  // comme texte.
  loader: { ".md": "text" },
  logLevel: "warning",
});

// Le cœur de chiffrement de l'assistant lit son WebAssembly à côté du module
// qui le charge (`./pkg/…`, relatif à `import.meta.url`). Une fois compilé, ce
// module est `dist/jobs/tchap-bot.mjs` : le fichier est copié à côté.
const WASM = "pkg/matrix_sdk_crypto_wasm_bg.wasm";
const cryptoDir = dirname(
  fileURLToPath(import.meta.resolve("@matrix-org/matrix-sdk-crypto-wasm")),
);
await mkdir("dist/jobs/pkg", { recursive: true });
await copyFile(join(cryptoDir, WASM), join("dist/jobs", WASM));
