import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { headers } from "next/headers";
import { insertReport, setReportEventId } from "@/lib/page-report/report-store";
import type { Fetch } from "@/lib/tchap";

const { REPORT_ID } = vi.hoisted(() => ({
  REPORT_ID: "0b6c1f0e-3c1a-4d2b-9e8f-1a2b3c4d5e6f",
}));

vi.mock("next/headers", () => ({ headers: vi.fn() }));
vi.mock("@/db/client", () => ({ getDatabase: vi.fn(() => "db") }));
vi.mock("@/lib/page-report/report-store", () => ({
  insertReport: vi.fn(() => Promise.resolve(REPORT_ID)),
  setReportEventId: vi.fn(() => Promise.resolve()),
}));
vi.mock("@/lib/notebooks", () => ({
  notebookExists: vi.fn(() => Promise.resolve(true)),
  getNotebook: vi.fn(() =>
    Promise.resolve({
      id: "CC_A",
      onlineVersion: 1,
      municipalityName: null,
      departmentName: null,
      departmentCode: null,
      pages: [{ number: 3, width: 800, height: 1200, text: "" }],
    }),
  ),
}));
vi.mock("@/lib/page-image", () => ({
  getPageImage: vi.fn(() =>
    Promise.resolve({
      key: "notebooks/CC_A/v1/3.jpg",
      contentType: "image/jpeg",
    }),
  ),
}));
vi.mock("@/lib/s3-storage", () => ({
  openObject: vi.fn(() =>
    Promise.resolve({
      body: new Blob([new Uint8Array([1, 2, 3])]).stream(),
      contentLength: 3,
      etag: undefined,
    }),
  ),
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

const SEND =
  /^https:\/\/matrix\.test\/_matrix\/client\/v3\/rooms\/!salon%3Amatrix\.test\/send\/m\.room\.message\/[0-9a-f-]{36}$/;

describe("reportPage", () => {
  it("enregistre le signalement, poste l'image de la page avec le signalement en légende, puis ses boutons", async () => {
    vi.stubEnv("TCHAP_HOMESERVER_URL", "https://matrix.test");
    vi.stubEnv("TCHAP_ACCESS_TOKEN", "jeton-fictif");
    vi.stubEnv("TCHAP_ROOM_ID", "!salon:matrix.test");
    const fetch = vi.fn<Fetch>((url) =>
      Promise.resolve(
        url.includes("/media/")
          ? Response.json({ content_uri: "mxc://matrix.test/abc" })
          : Response.json({ event_id: "$signalement" }),
      ),
    );
    vi.stubGlobal("fetch", fetch);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { reportPage } = await loadAction();

    await expect(reportPage({ status: "idle" }, form())).resolves.toEqual({
      status: "sent",
    });
    const [
      [uploadUrl, upload],
      [messageUrl, message],
      [buttonUrl, button],
      [keepUrl, keep],
    ] = fetch.mock.calls;
    expect(fetch).toHaveBeenCalledTimes(4);
    expect(uploadUrl).toBe(
      "https://matrix.test/_matrix/media/v3/upload?filename=CC_A-page-3.jpg",
    );
    expect(upload.body).toEqual(new Uint8Array([1, 2, 3]));
    expect(messageUrl).toMatch(SEND);
    expect(JSON.parse(String(message.body))).toMatchObject({
      msgtype: "m.image",
      filename: "CC_A-page-3.jpg",
      format: "org.matrix.custom.html",
      url: "mxc://matrix.test/abc",
      info: { mimetype: "image/jpeg", size: 3, w: 800, h: 1200 },
      "fr.gouv.cahiers-citoyens.report": {
        notebook_id: "CC_A",
        page: 3,
        report_id: REPORT_ID,
      },
    });
    expect(String(message.body)).toContain(
      "https://site.test/notebooks/CC_A#page-3",
    );
    expect(buttonUrl).toBe(
      `${messageUrl.replace("m.room.message", "m.reaction")}-button`,
    );
    expect(JSON.parse(String(button.body))).toEqual({
      "m.relates_to": {
        rel_type: "m.annotation",
        event_id: "$signalement",
        key: "Masquer la page",
      },
    });
    expect(keepUrl).toBe(
      `${messageUrl.replace("m.room.message", "m.reaction")}-keep`,
    );
    expect(JSON.parse(String(keep.body))).toEqual({
      "m.relates_to": {
        rel_type: "m.annotation",
        event_id: "$signalement",
        key: "Laisser en ligne",
      },
    });
    expect(setReportEventId).toHaveBeenCalledWith(
      "db",
      REPORT_ID,
      "$signalement",
    );
    expect(error).not.toHaveBeenCalled();
  });

  it("poste le signalement en texte, sans identifiant, quand l'image et la base échouent", async () => {
    vi.stubEnv("TCHAP_HOMESERVER_URL", "https://matrix.test");
    vi.stubEnv("TCHAP_ACCESS_TOKEN", "jeton-fictif");
    vi.stubEnv("TCHAP_ROOM_ID", "!salon:matrix.test");
    const fetch = vi.fn<Fetch>((url) =>
      Promise.resolve(
        url.includes("/media/")
          ? new Response(null, { status: 413 })
          : Response.json({ event_id: "$signalement" }),
      ),
    );
    vi.stubGlobal("fetch", fetch);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(insertReport).mockRejectedValueOnce(
      new Error("base indisponible"),
    );
    const { reportPage } = await loadAction();

    await expect(reportPage({ status: "idle" }, form())).resolves.toEqual({
      status: "sent",
    });
    const [, [messageUrl, message]] = fetch.mock.calls;
    expect(messageUrl).toMatch(SEND);
    expect(JSON.parse(String(message.body))).toMatchObject({
      msgtype: "m.text",
      format: "org.matrix.custom.html",
      "fr.gouv.cahiers-citoyens.report": { notebook_id: "CC_A", page: 3 },
    });
    expect(JSON.parse(String(message.body))).not.toHaveProperty([
      "fr.gouv.cahiers-citoyens.report",
      "report_id",
    ]);
    expect(error).toHaveBeenCalledWith(
      expect.stringContaining('"event":"report.store-failed"'),
    );
    expect(error).toHaveBeenCalledWith(
      expect.stringContaining('"event":"report.image-failed"'),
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
