import { NotFound, S3ServiceException } from "@aws-sdk/client-s3";
import { describe, expect, it } from "vitest";
import { createS3Client } from "@/lib/s3-storage";
import { createS3UploadStorage } from "./s3-upload-storage";

const SETTINGS = {
  endpoint: "https://s3.example.test",
  region: "eu-west-2",
  bucket: "fictive-bucket",
  prefix: "test/",
  accessKeyId: "FAKEKEYID",
  secretAccessKey: "fake-secret",
};

const SIGNED_AT = new Date("2026-11-26T10:07:42Z");

// Répond à la place du réseau, au début de la pile du SDK.
function storageAnswering(answer: () => Promise<void>) {
  const client = createS3Client(SETTINGS);
  const inputs: unknown[] = [];
  client.middlewareStack.add(
    () => async (args) => {
      inputs.push(args.input);
      await answer();
      return { output: { $metadata: {} }, response: {} };
    },
    { step: "initialize" },
  );
  return { inputs, storage: createS3UploadStorage(SETTINGS, client) };
}

describe("createS3UploadStorage", () => {
  it("cherche l'objet sous le préfixe du bucket", async () => {
    const { inputs, storage } = storageAnswering(async () => {});

    await expect(storage.exists("incoming/a.zip")).resolves.toBe(true);

    expect(inputs).toEqual([
      {
        Bucket: "fictive-bucket",
        Key: "test/incoming/a.zip",
      },
    ]);
  });

  it("répond false pour un objet absent", async () => {
    const { storage } = storageAnswering(async () => {
      throw new NotFound({ message: "absent", $metadata: {} });
    });

    await expect(storage.exists("incoming/a.zip")).resolves.toBe(false);
  });

  it("laisse passer les autres erreurs", async () => {
    const denied = new S3ServiceException({
      name: "AccessDenied",
      $fault: "client",
      $metadata: {},
    });
    const { storage } = storageAnswering(async () => {
      throw denied;
    });

    await expect(storage.exists("incoming/a.zip")).rejects.toBe(denied);
  });

  it("signe un PUT que curl -T peut utiliser sans en-tête", async () => {
    const storage = createS3UploadStorage(SETTINGS);

    const url = new URL(
      await storage.presignPut("incoming/a.zip", 900, SIGNED_AT),
    );

    expect(url.origin + url.pathname).toBe(
      "https://s3.example.test/fictive-bucket/test/incoming/a.zip",
    );
    expect(url.searchParams.get("X-Amz-Date")).toBe("20261126T100742Z");
    expect(url.searchParams.get("X-Amz-Expires")).toBe("900");
    expect(url.searchParams.get("X-Amz-SignedHeaders")).toBe("host");
    expect([...url.searchParams.keys()].sort()).toEqual([
      "X-Amz-Algorithm",
      "X-Amz-Content-Sha256",
      "X-Amz-Credential",
      "X-Amz-Date",
      "X-Amz-Expires",
      "X-Amz-Signature",
      "X-Amz-SignedHeaders",
      "x-id",
    ]);
  });

  it("signe un GET du rapport", async () => {
    const storage = createS3UploadStorage(SETTINGS);

    const url = new URL(
      await storage.presignGet("reports/a.json", 604_800, SIGNED_AT),
    );

    expect(url.origin + url.pathname).toBe(
      "https://s3.example.test/fictive-bucket/test/reports/a.json",
    );
    expect(url.searchParams.get("X-Amz-Expires")).toBe("604800");
    expect(url.searchParams.get("x-id")).toBe("GetObject");
  });
});
