import { describe, expect, it } from "vitest";
import { type UploadStorage, offerUpload } from "./upload-offer";

const NOW = new Date("2026-11-26T10:07:42Z");

function fakeStorage(existing: readonly string[]): UploadStorage {
  return {
    async exists(key) {
      return existing.includes(key);
    },
    async presignPut(key, expiresIn, signedAt) {
      return `https://s3.example.test/put/${key}?ttl=${expiresIn}&at=${signedAt.toISOString()}`;
    },
    async presignGet(key, expiresIn, signedAt) {
      return `https://s3.example.test/get/${key}?ttl=${expiresIn}&at=${signedAt.toISOString()}`;
    },
  };
}

describe("offerUpload", () => {
  it("signe le dépôt dans incoming/ pour 15 min et le rapport pour 7 jours", async () => {
    const result = await offerUpload(fakeStorage([]), NOW);

    expect(result).toEqual({
      kind: "offered",
      offer: {
        delivery: "delivery-2026-11-26-1007.zip",
        upload_url:
          "https://s3.example.test/put/incoming/delivery-2026-11-26-1007.zip?ttl=900&at=2026-11-26T10:07:42.000Z",
        report_url:
          "https://s3.example.test/get/reports/delivery-2026-11-26-1007.json?ttl=604800&at=2026-11-26T10:07:42.000Z",
        expires_at: "2026-11-26T10:22:42.000Z",
      },
    });
  });

  it.each([
    "incoming/delivery-2026-11-26-1007.zip",
    "deliveries/delivery-2026-11-26-1007.zip",
  ])("refuse le nom de la minute quand %s existe", async (key) => {
    const result = await offerUpload(fakeStorage([key]), NOW);

    expect(result).toEqual({
      kind: "taken",
      delivery: "delivery-2026-11-26-1007.zip",
    });
  });
});
