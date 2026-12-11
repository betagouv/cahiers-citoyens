import { afterEach, describe, expect, it, vi } from "vitest";
import { nodeRuntime } from "./bot-job";

describe("nodeRuntime", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("journalise une ligne JSON sur la sortie d'erreur", () => {
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    nodeRuntime().log({ event: "bot.unconfigured", missing: ["BOT_API_URL"] });

    expect(error).toHaveBeenCalledWith(
      '{"event":"bot.unconfigured","missing":["BOT_API_URL"]}',
    );
  });

  it.each(["SIGTERM", "SIGINT"] as const)(
    "demande l'arrêt sur %s",
    (signal) => {
      const listener = vi.fn();

      nodeRuntime().onStop(listener);
      process.emit(signal);

      expect(listener).toHaveBeenCalledOnce();
      process.removeAllListeners("SIGTERM");
      process.removeAllListeners("SIGINT");
    },
  );

  it("attend le délai demandé, avec le fetch de Node", async () => {
    const runtime = nodeRuntime();

    await expect(
      runtime.sleep(1, new AbortController().signal),
    ).resolves.toBeUndefined();
    expect(runtime.fetch).toBe(fetch);
  });

  it("écourte l'attente au signal d'arrêt", async () => {
    const stop = new AbortController();
    const waiting = nodeRuntime().sleep(60_000, stop.signal);

    stop.abort();

    await expect(waiting).resolves.toBeUndefined();
  });
});
