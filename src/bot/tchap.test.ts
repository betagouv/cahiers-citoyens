import { describe, expect, it, vi } from "vitest";
import { runBotJob } from "./bot-job";

vi.mock("./bot-job", () => ({
  nodeRuntime: () => "runtime",
  runBotJob: vi.fn(async () => 1),
}));

describe("worker tchap-bot", () => {
  it("efface l'environnement du site, lance l'assistant et en reprend le code de sortie", async () => {
    process.env.DATABASE_URL = "postgres://ecrivain@base.test/cahiers";
    try {
      await import("./tchap");

      expect(runBotJob).toHaveBeenCalledWith(process.env, "runtime");
      expect(process.env.DATABASE_URL).toBeUndefined();
      expect(process.exitCode).toBe(1);
    } finally {
      process.exitCode = 0;
    }
  });
});
