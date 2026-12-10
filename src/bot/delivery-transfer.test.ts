import { describe, expect, it, vi } from "vitest";
import type { Fetch } from "../lib/tchap";
import {
  fetchDeliveryReport,
  parseDeliveryReport,
  uploadDelivery,
} from "./delivery-transfer";

const UPLOAD_URL =
  "https://s3.example.test/put/incoming/delivery-2026-12-10-0931.zip?X-Amz-Signature=signature-fictive";
const REPORT_URL =
  "https://s3.example.test/get/reports/delivery-2026-12-10-0931.json?X-Amz-Signature=signature-fictive";

// Un rapport tel que l'écrit le job d'ingestion.
const REJECTED = {
  schema_version: 1,
  delivery: "delivery-2026-12-10-0931.zip",
  received_at: "2026-12-10T09:31:10.000Z",
  finished_at: "2026-12-10T09:32:00.000Z",
  status: "rejected",
  notebooks: { published: 0, replaced: 0, unchanged: 0 },
  errors: [
    {
      notebook: "CC_A",
      file: "CC_A/CC_A.json",
      page: 2,
      code: "missing-image",
      message: "Image absente : CC_A/page-2.jpg",
    },
    { code: "unreadable-archive", message: "Archive illisible" },
  ],
};

describe("parseDeliveryReport", () => {
  it("lit les comptes d'un dépôt publié", () => {
    expect(
      parseDeliveryReport({
        ...REJECTED,
        status: "applied",
        notebooks: { published: 5, replaced: 1, unchanged: 2 },
        errors: [],
      }),
    ).toEqual({
      status: "applied",
      notebooks: { published: 5, replaced: 1, unchanged: 2 },
    });
  });

  it("lit les erreurs d'un dépôt refusé, sans les champs inutiles", () => {
    expect(parseDeliveryReport(REJECTED)).toEqual({
      status: "rejected",
      errors: [
        {
          notebook: "CC_A",
          page: 2,
          message: "Image absente : CC_A/page-2.jpg",
        },
        { message: "Archive illisible" },
      ],
    });
  });

  it("lit un dépôt en échec", () => {
    expect(parseDeliveryReport({ ...REJECTED, status: "failed" })).toEqual({
      status: "failed",
    });
  });

  it.each([
    null,
    [],
    { ...REJECTED, status: "received" },
    { ...REJECTED, errors: "aucune" },
    { ...REJECTED, errors: [{ code: "missing-image" }] },
    { ...REJECTED, status: "applied", notebooks: { published: 5 } },
    {
      ...REJECTED,
      status: "applied",
      notebooks: { published: -1, replaced: 0, unchanged: 0 },
    },
  ])("refuse un rapport mal formé : %j", (json) => {
    expect(() => parseDeliveryReport(json)).toThrow(
      "Rapport de dépôt invalide",
    );
  });
});

describe("uploadDelivery", () => {
  it("dépose le fichier par un PUT sans en-tête", async () => {
    const fetch = vi.fn<Fetch>(async () => new Response(null));

    await uploadDelivery(UPLOAD_URL, new TextEncoder().encode("PK"), {
      fetch,
    });

    const [[url, init]] = fetch.mock.calls;
    expect(url).toBe(UPLOAD_URL);
    expect(init.method).toBe("PUT");
    expect(init.headers).toBeUndefined();
    expect(init.body).toEqual(new TextEncoder().encode("PK"));
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("lève avec le statut seul, sans l'URL signée", async () => {
    const fetch = vi.fn<Fetch>(
      async () => new Response(UPLOAD_URL, { status: 403 }),
    );

    await expect(
      uploadDelivery(UPLOAD_URL, new Uint8Array(), { fetch }),
    ).rejects.toThrow(/^Stockage en 403$/);
  });
});

describe("fetchDeliveryReport", () => {
  it("lit le rapport écrit", async () => {
    const fetch = vi.fn<Fetch>(async () => Response.json(REJECTED));

    await expect(fetchDeliveryReport(REPORT_URL, { fetch })).resolves.toEqual(
      expect.objectContaining({ status: "rejected" }),
    );
    expect(fetch.mock.calls[0][0]).toBe(REPORT_URL);
    expect(fetch.mock.calls[0][1].method).toBe("GET");
  });

  it.each([404, 403])(
    "renvoie undefined tant que le rapport manque (%i)",
    async (status) => {
      const fetch = vi.fn<Fetch>(async () => new Response(null, { status }));

      await expect(
        fetchDeliveryReport(REPORT_URL, { fetch }),
      ).resolves.toBeUndefined();
    },
  );

  it("lève sur une autre erreur, avec le statut seul", async () => {
    const fetch = vi.fn<Fetch>(
      async () => new Response(REPORT_URL, { status: 500 }),
    );

    await expect(fetchDeliveryReport(REPORT_URL, { fetch })).rejects.toThrow(
      /^Stockage en 500$/,
    );
  });
});
