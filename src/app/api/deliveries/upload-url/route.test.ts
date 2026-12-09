import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createS3UploadStorage } from "@/lib/delivery-upload/s3-upload-storage";
import type { UploadStorage } from "@/lib/delivery-upload/upload-offer";
import { POST } from "./route";

vi.mock("@/lib/delivery-upload/s3-upload-storage", () => ({
  createS3UploadStorage: vi.fn(),
}));

const TOKEN = "jeton-fictif-0123456789";
const URL = "http://localhost/api/deliveries/upload-url";

const S3_ENV = {
  S3_ENDPOINT: "https://s3.example.test",
  S3_REGION: "eu-west-2",
  S3_BUCKET: "fictive-bucket",
  S3_PREFIX: "test/",
  S3_ACCESS_KEY_ID: "FAKEKEYID",
  S3_SECRET_ACCESS_KEY: "fake-secret",
};

function askUploadUrl(authorization?: string): Request {
  const headers = authorization ? { authorization } : undefined;
  return new Request(URL, { method: "POST", headers });
}

function fakeStorage(existing: readonly string[]): UploadStorage {
  return {
    async exists(key) {
      return existing.includes(key);
    },
    async presignPut(key) {
      return `https://s3.example.test/put/${key}`;
    },
    async presignGet(key) {
      return `https://s3.example.test/get/${key}`;
    },
  };
}

beforeEach(() => {
  vi.stubEnv("DELIVERY_NOTIFY_TOKEN", TOKEN);
  vi.stubEnv("LOCAL_BUCKET_DIR", "");
  for (const [name, value] of Object.entries(S3_ENV)) vi.stubEnv(name, value);
  vi.useFakeTimers({ now: new Date("2026-11-26T10:07:42Z") });
  vi.mocked(createS3UploadStorage).mockReturnValue(fakeStorage([]));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
  vi.mocked(createS3UploadStorage).mockReset();
});

describe("POST /api/deliveries/upload-url", () => {
  it("répond 401 sans corps pour un jeton absent ou faux", async () => {
    for (const request of [askUploadUrl(), askUploadUrl("Bearer faux")]) {
      const response = await POST(request);
      expect(response.status).toBe(401);
      await expect(response.text()).resolves.toBe("");
    }
    expect(createS3UploadStorage).not.toHaveBeenCalled();
  });

  it("répond 401 quand aucun jeton n'est configuré", async () => {
    vi.stubEnv("DELIVERY_NOTIFY_TOKEN", undefined);

    const response = await POST(askUploadUrl("Bearer "));

    expect(response.status).toBe(401);
  });

  it("répond 503 quand les dépôts vivent dans un dossier local", async () => {
    vi.stubEnv("LOCAL_BUCKET_DIR", "data/bucket");

    const response = await POST(askUploadUrl(`Bearer ${TOKEN}`));

    expect(response.status).toBe(503);
    expect(createS3UploadStorage).not.toHaveBeenCalled();
  });

  it("donne les URL signées du dépôt de la minute", async () => {
    const response = await POST(askUploadUrl(`Bearer ${TOKEN}`));

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual({
      delivery: "delivery-2026-11-26-1007.zip",
      upload_url:
        "https://s3.example.test/put/incoming/delivery-2026-11-26-1007.zip",
      report_url:
        "https://s3.example.test/get/reports/delivery-2026-11-26-1007.json",
      expires_at: "2026-11-26T10:22:42.000Z",
    });
    expect(createS3UploadStorage).toHaveBeenCalledWith({
      endpoint: "https://s3.example.test",
      region: "eu-west-2",
      bucket: "fictive-bucket",
      prefix: "test/",
      accessKeyId: "FAKEKEYID",
      secretAccessKey: "fake-secret",
    });
  });

  it("répond 409 quand un dépôt de la même minute existe", async () => {
    vi.mocked(createS3UploadStorage).mockReturnValue(
      fakeStorage(["deliveries/delivery-2026-11-26-1007.zip"]),
    );

    const response = await POST(askUploadUrl(`Bearer ${TOKEN}`));

    expect(response.status).toBe(409);
    expect(response.headers.get("retry-after")).toBe("60");
  });
});
