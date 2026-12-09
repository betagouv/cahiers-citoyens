import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { headers } from "next/headers";
import type { Fetch } from "@/lib/tchap";

vi.mock("next/headers", () => ({ headers: vi.fn() }));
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

describe("reportPage", () => {
  it("poste le signalement, son bouton, puis l'image de la page dans le salon Tchap", async () => {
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
    const send =
      /^https:\/\/matrix\.test\/_matrix\/client\/v3\/rooms\/!salon%3Amatrix\.test\/send\/m\.room\.message\/[0-9a-f-]{36}$/;
    const [
      [textUrl, text],
      [buttonUrl, button],
      [uploadUrl, upload],
      [imageUrl, image],
    ] = fetch.mock.calls;
    expect(textUrl).toMatch(send);
    expect(buttonUrl).toBe(
      `${textUrl.replace("m.room.message", "m.reaction")}-button`,
    );
    expect(JSON.parse(String(button.body))).toEqual({
      "m.relates_to": {
        rel_type: "m.annotation",
        event_id: "$signalement",
        key: "Masquer la page",
      },
    });
    expect(JSON.parse(String(text.body))).toMatchObject({
      msgtype: "m.text",
      "fr.gouv.cahiers-citoyens.report": { notebook_id: "CC_A", page: 3 },
    });
    expect(String(text.body)).toContain(
      "https://site.test/notebooks/CC_A#page-3",
    );
    expect(uploadUrl).toBe(
      "https://matrix.test/_matrix/media/v3/upload?filename=CC_A-page-3.jpg",
    );
    expect(upload.body).toEqual(new Uint8Array([1, 2, 3]));
    expect(imageUrl).toMatch(send);
    expect(imageUrl).not.toBe(textUrl);
    expect(JSON.parse(String(image.body))).toEqual({
      msgtype: "m.image",
      body: "CC_A-page-3.jpg",
      url: "mxc://matrix.test/abc",
      info: { mimetype: "image/jpeg", size: 3, w: 800, h: 1200 },
    });
    expect(error).not.toHaveBeenCalled();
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
