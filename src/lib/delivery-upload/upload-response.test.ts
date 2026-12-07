import { describe, expect, it } from "vitest";
import { localBucketResponse, uploadOfferResponse } from "./upload-response";

const OFFER = {
  delivery: "delivery-2026-11-26-1007.zip",
  upload_url: "https://s3.example.test/put",
  report_url: "https://s3.example.test/get",
  expires_at: "2026-11-26T10:22:42.000Z",
};

describe("uploadOfferResponse", () => {
  it("renvoie l'offre en JSON, hors cache", async () => {
    const response = uploadOfferResponse({ kind: "offered", offer: OFFER });

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual(OFFER);
  });

  it("répond 409 avec Retry-After quand le nom de la minute est pris", async () => {
    const response = uploadOfferResponse({
      kind: "taken",
      delivery: "delivery-2026-11-26-1007.zip",
    });

    expect(response.status).toBe(409);
    expect(response.headers.get("retry-after")).toBe("60");
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual({
      error:
        "Le dépôt delivery-2026-11-26-1007.zip existe déjà : un seul dépôt par minute. Redemander un lien dans 60 secondes.",
    });
  });
});

describe("localBucketResponse", () => {
  it("répond 503 avec un message en français", async () => {
    const response = localBucketResponse();

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      error:
        "Lien d'envoi indisponible : ce serveur range les dépôts dans un dossier local (LOCAL_BUCKET_DIR), pas dans un bucket S3.",
    });
  });
});
