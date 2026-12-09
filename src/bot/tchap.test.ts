import { describe, expect, it, vi } from "vitest";
import { runBotJob } from "./bot-job";

vi.mock("./bot-job", () => ({
  nodeRuntime: () => "runtime",
  runBotJob: vi.fn(async () => 1),
}));

describe("worker tchap-bot", () => {
  it("lance l'assistant avec l'environnement et en reprend le code de sortie", async () => {
    try {
      await import("./tchap");

      expect(runBotJob).toHaveBeenCalledWith(process.env, "runtime");
      expect(process.exitCode).toBe(1);
    } finally {
      process.exitCode = 0;
    }
  });
});
