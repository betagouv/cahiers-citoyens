import { describe, expect, it, vi } from "vitest";
import { runAskCli } from "./ask-command";

vi.mock("./ask-command", () => ({
  nodeAskRuntime: () => "runtime",
  runAskCli: vi.fn(async () => 2),
}));

describe("ask-cli", () => {
  it("pose la question des arguments et en reprend le code de sortie", async () => {
    const argv = process.argv;
    process.argv = ["bun", "ask-cli.ts", "combien", "de cahiers ?"];
    try {
      await import("./ask-cli");

      expect(runAskCli).toHaveBeenCalledWith(
        ["combien", "de cahiers ?"],
        process.env,
        "runtime",
      );
      expect(process.exitCode).toBe(2);
    } finally {
      process.argv = argv;
      process.exitCode = 0;
    }
  });
});
