import { expect, it, vi } from "vitest";
import { runImportDebate } from "./debate/run-import-debate";

vi.mock("./debate/run-import-debate", () => ({
  runImportDebate: vi.fn(),
}));

it("lance l'import avec les arguments et l'environnement", async () => {
  vi.stubGlobal("process", {
    ...process,
    argv: ["node", "scripts/import-debate.ts", "/export"],
  });

  await import("./import-debate");

  expect(runImportDebate).toHaveBeenCalledWith(["/export"], process.env);
  vi.unstubAllGlobals();
});
