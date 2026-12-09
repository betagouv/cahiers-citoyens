import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { headers } from "next/headers";
import type { Fetch } from "@/lib/tchap";

vi.mock("next/headers", () => ({ headers: vi.fn() }));
vi.mock("@/lib/notebooks", () => ({
  notebookExists: vi.fn(() => Promise.resolve(true)),
}));

function form(): FormData {
  const data = new FormData();
  data.append("notebook", "CC_A");
  data.append("page", "3");
  data.append("reason", "transcription");
  return data;
}

// Chaque test part d'une action neuve : la limite de fréquence est propre au module.
async function loadAction() {
  vi.resetModules();
  return import("./actions");
}

beforeEach(() => {
  vi.mocked(headers).mockResolvedValue(
    new Headers({ origin: "https://site.test" }),
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("reportPage", () => {
  it("poste le signalement dans le salon Tchap configuré", async () => {
    vi.stubEnv("TCHAP_HOMESERVER_URL", "https://matrix.test");
    vi.stubEnv("TCHAP_ACCESS_TOKEN", "jeton-fictif");
    vi.stubEnv("TCHAP_ROOM_ID", "!salon:matrix.test");
    const fetch = vi.fn<Fetch>(() => Promise.resolve(new Response("{}")));
    vi.stubGlobal("fetch", fetch);
    const { reportPage } = await loadAction();

    await expect(reportPage({ status: "idle" }, form())).resolves.toEqual({
      status: "sent",
    });
    const [[url, init]] = fetch.mock.calls;
    expect(url).toMatch(
      /^https:\/\/matrix\.test\/_matrix\/client\/v3\/rooms\/!salon%3Amatrix\.test\/send\/m\.room\.message\/[0-9a-f-]{36}$/,
    );
    expect(String(init.body)).toContain(
      "https://site.test/notebooks/CC_A#page-3",
    );
  });

  it("journalise et échoue sans Tchap configuré, ni origine", async () => {
    vi.stubEnv("TCHAP_HOMESERVER_URL", "");
    vi.mocked(headers).mockResolvedValue(new Headers());
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { reportPage } = await loadAction();

    await expect(reportPage({ status: "idle" }, form())).resolves.toEqual({
      status: "failed",
    });
    expect(error).toHaveBeenCalledWith(
      expect.stringContaining('"event":"report.unsent"'),
    );
  });
});
