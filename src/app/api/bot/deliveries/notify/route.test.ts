import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { after } from "next/server";
import { runIngestJob } from "@/ingestion/ingest-job";

vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("@/ingestion/ingest-job", () => ({
  runIngestJob: vi.fn(async () => 0),
}));

const BOT_TOKEN = "jeton-api-fictif-0123456789";
const CONDORCET_TOKEN = "jeton-fictif-0123456789";

function notify(url: string, authorization?: string): Request {
  const headers = authorization ? { authorization } : undefined;
  return new Request(url, { method: "POST", headers, body: "{}" });
}

// Les deux routes chargées ensemble, avec une limite de fréquence neuve.
async function loadRoutes() {
  vi.resetModules();
  const [bot, condorcet] = await Promise.all([
    import("./route"),
    import("../../../deliveries/notify/route"),
  ]);
  return {
    bot: () =>
      bot.POST(
        notify(
          "http://localhost/api/bot/deliveries/notify",
          `Bearer ${BOT_TOKEN}`,
        ),
      ),
    condorcet: () =>
      condorcet.POST(
        notify(
          "http://localhost/api/deliveries/notify",
          `Bearer ${CONDORCET_TOKEN}`,
        ),
      ),
    POST: bot.POST,
  };
}

beforeEach(() => {
  vi.stubEnv("BOT_API_TOKEN", BOT_TOKEN);
  vi.stubEnv("DELIVERY_NOTIFY_TOKEN", CONDORCET_TOKEN);
  vi.useFakeTimers({ now: new Date("2026-12-10T09:31:05Z") });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
  vi.mocked(after).mockReset();
  vi.mocked(runIngestJob).mockClear();
});

describe("POST /api/bot/deliveries/notify", () => {
  it("répond 401 sans corps pour un jeton absent ou faux", async () => {
    const { POST } = await loadRoutes();
    const url = "http://localhost/api/bot/deliveries/notify";

    for (const request of [
      notify(url),
      notify(url, "Bearer faux"),
      notify(url, `Bearer ${CONDORCET_TOKEN}`),
    ]) {
      const response = await POST(request);
      expect(response.status).toBe(401);
      await expect(response.text()).resolves.toBe("");
    }
    expect(after).not.toHaveBeenCalled();
  });

  it("accepte et lance le job après la réponse", async () => {
    const routes = await loadRoutes();

    const response = await routes.bot();

    expect(response.status).toBe(202);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual({ status: "accepted" });
    const [[task]] = vi.mocked(after).mock.calls;
    if (typeof task === "function") await task();
    expect(runIngestJob).toHaveBeenCalledWith(["run"], process.env);
  });

  it("partage la limite de 30 s avec la route de Condorcet", async () => {
    const routes = await loadRoutes();

    await routes.condorcet();
    vi.advanceTimersByTime(29_999);
    const throttled = await routes.bot();
    vi.advanceTimersByTime(1);
    await routes.bot();
    const throttledCondorcet = await routes.condorcet();

    expect([throttled.status, throttledCondorcet.status]).toEqual([202, 202]);
    expect(after).toHaveBeenCalledTimes(2);
  });
});
