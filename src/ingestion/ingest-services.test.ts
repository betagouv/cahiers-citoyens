import { afterEach, describe, expect, it, vi } from "vitest";
import { embedPendingChunks } from "../../scripts/embed-chunks";
import { createFileBucket } from "./file-bucket";
import { openIngestServices, openS3Storage } from "./ingest-services";

const fake = await vi.hoisted(async () => {
  const { createFakePostgres } = await import("../test/fake-postgres");
  return createFakePostgres();
});
vi.mock("postgres", () => ({ default: fake.connect }));
vi.mock("../../scripts/embed-chunks", () => ({
  embedPendingChunks: vi.fn(async () => 5),
}));

const S3_ENV = {
  S3_ENDPOINT: "https://s3.example",
  S3_REGION: "region-1",
  S3_BUCKET: "bucket",
  S3_ACCESS_KEY_ID: "id",
  S3_SECRET_ACCESS_KEY: "secret",
};
const URL = "postgres://test/app";

function fileStorage() {
  const bucket = createFileBucket("/nonexistent");
  return { store: bucket, images: bucket };
}

afterEach(() => {
  fake.reset();
  vi.clearAllMocks();
});

describe("openS3Storage", () => {
  it("ouvre le bucket des variables S3_*", () => {
    const storage = openS3Storage(S3_ENV);
    expect(Object.keys(storage.store)).toEqual([
      "list",
      "copy",
      "remove",
      "download",
      "modifiedAt",
      "writeJson",
    ]);
    expect(Object.keys(storage.images)).toEqual(["put", "remove"]);
  });

  it("signale les variables manquantes", () => {
    expect(() => openS3Storage({})).toThrow("variables manquantes");
  });
});

describe("openIngestServices", () => {
  it("ouvre la base, le verrou et le stockage, et vectorise avec Albert", async () => {
    const log = vi.fn();
    const services = openIngestServices(
      { DATABASE_URL: URL, ALBERT_API_KEY: "clé" },
      fileStorage,
      log,
    );

    expect(fake.urls).toEqual([URL, URL]);
    await expect(services.embedPending?.()).resolves.toBe(5);
    const [[db, albert, options, logged]] =
      vi.mocked(embedPendingChunks).mock.calls;
    expect(db).toBe(services.db);
    expect(typeof albert.embed).toBe("function");
    expect(options).toEqual({ batchSize: 32, limit: Number.MAX_SAFE_INTEGER });
    expect(logged).toBe(log);
    await services.close();
    expect(fake.ended).toBe(true);
  });

  it("poste les alertes au webhook de ALERT_WEBHOOK_URL", async () => {
    const fetch = vi.fn(() => Promise.resolve(new Response(null)));
    vi.stubGlobal("fetch", fetch);
    const log = vi.fn();
    const services = openIngestServices(
      { DATABASE_URL: URL, ALERT_WEBHOOK_URL: "http://hook.test/" },
      fileStorage,
      log,
    );

    await services.alert({ event: "incoming.stale", text: "t", details: {} });

    expect(fetch).toHaveBeenCalledWith("http://hook.test/", expect.anything());
    expect(log).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();
  });

  it("poste les pages remises en ligne dans le salon TCHAP_ROOM_ID", async () => {
    const fetch = vi.fn(() => Promise.resolve(Response.json({})));
    vi.stubGlobal("fetch", fetch);
    const services = openIngestServices(
      {
        DATABASE_URL: URL,
        TCHAP_HOMESERVER_URL: "https://matrix.test",
        TCHAP_ACCESS_TOKEN: "jeton-fictif",
        TCHAP_ROOM_ID: "!moderation:matrix.test",
      },
      fileStorage,
      vi.fn(),
    );

    await services.notifyUnhidden([{ notebookId: "CC_A", page: 3 }]);

    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining(
        "https://matrix.test/_matrix/client/v3/rooms/!moderation%3Amatrix.test/send/m.room.message/",
      ),
      expect.anything(),
    );
    vi.unstubAllGlobals();
  });

  it("annonce les étapes des dépôts dans le salon TCHAP_DELIVERY_ROOM_ID", async () => {
    const fetch = vi.fn(() =>
      Promise.resolve(Response.json({ event_id: "$e" })),
    );
    vi.stubGlobal("fetch", fetch);
    const services = openIngestServices(
      {
        DATABASE_URL: URL,
        TCHAP_HOMESERVER_URL: "https://matrix.test",
        TCHAP_ACCESS_TOKEN: "jeton-fictif",
        TCHAP_DELIVERY_ROOM_ID: "!depots:matrix.test",
      },
      fileStorage,
      vi.fn(),
    );

    await services.announce({
      step: "received",
      delivery: "delivery-2026-11-24-0930.zip",
    });

    expect(fetch).toHaveBeenCalledWith(
      "https://matrix.test/_matrix/client/v3/rooms/!depots%3Amatrix.test/send/m.room.message/delivery-step-delivery-2026-11-24-0930.zip-received",
      expect.anything(),
    );
    vi.unstubAllGlobals();
  });

  it("ne vectorise pas sans clé Albert", () => {
    const services = openIngestServices(
      { DATABASE_URL: URL },
      fileStorage,
      vi.fn(),
    );
    expect(services.embedPending).toBeUndefined();
  });

  it("refuse une URL de base absente avant toute connexion", () => {
    expect(() => openIngestServices({}, fileStorage, vi.fn())).toThrow(
      "DATABASE_URL est obligatoire",
    );
    expect(fake.urls).toEqual([]);
  });
});
