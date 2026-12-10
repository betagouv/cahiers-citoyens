import { runImportDebate } from "./debate/run-import-debate";

await runImportDebate(process.argv.slice(2), process.env);
