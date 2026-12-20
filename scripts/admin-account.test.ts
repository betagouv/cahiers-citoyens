import { expect, it, vi } from "vitest";
import { runAdminAccount } from "../src/lib/admin/admin-account-command";

vi.mock("../src/lib/admin/admin-account-command", () => ({
  runAdminAccount: vi.fn(
    async (_args: string[], _env: unknown, write: (text: string) => void) => {
      write("Aucun compte.");
      return 0;
    },
  ),
}));

it("lance la commande avec les arguments et l'environnement, puis sort avec son code", async () => {
  vi.stubGlobal("process", {
    ...process,
    argv: ["node", "scripts/admin-account.ts", "lister"],
    exit: vi.fn(),
  });
  const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

  await import("./admin-account");

  expect(runAdminAccount).toHaveBeenCalledWith(
    ["lister"],
    process.env,
    expect.any(Function),
  );
  expect(log).toHaveBeenCalledWith("Aucun compte.");
  expect(process.exit).toHaveBeenCalledWith(0);
  log.mockRestore();
  vi.unstubAllGlobals();
});
