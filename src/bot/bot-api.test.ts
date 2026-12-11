import { describe, expect, it, vi } from "vitest";
import type { Fetch } from "../lib/tchap";
import { createBotApi } from "./bot-api";

const CONFIG = { baseUrl: "https://site.test", token: "jeton-api-fictif" };

function fakeFetch(response: () => Response) {
  return vi.fn<Fetch>(async () => response());
}

function sentRequest(fetch: ReturnType<typeof fakeFetch>) {
  const [[url, init]] = fetch.mock.calls;
  const body: unknown = JSON.parse(String(init.body));
  return {
    url,
    method: init.method,
    headers: Object.fromEntries(new Headers(init.headers)),
    body,
    signal: init.signal instanceof AbortSignal,
  };
}

const STATE = {
  epoch: 3,
  token: "s2",
  device: { deviceId: "BOTDEVICE", store: "c3RvY2s=" },
};

describe("createBotApi", () => {
  it("masque une page par POST, avec le jeton et un délai", async () => {
    const fetch = fakeFetch(() => Response.json({ result: "already-hidden" }));

    await expect(
      createBotApi(CONFIG, { fetch }).hidePage("CC_A", 3),
    ).resolves.toBe("already-hidden");
    expect(sentRequest(fetch)).toEqual({
      url: "https://site.test/api/bot/pages/hide",
      method: "POST",
      headers: {
        authorization: "Bearer jeton-api-fictif",
        "content-type": "application/json",
      },
      body: { notebookId: "CC_A", page: 3 },
      signal: true,
    });
  });

  it("remet une page en ligne par POST", async () => {
    const fetch = fakeFetch(() => Response.json({ result: "shown" }));

    await expect(
      createBotApi(CONFIG, { fetch }).showPage("CC_A", 3),
    ).resolves.toBe("shown");
    expect(sentRequest(fetch).url).toBe("https://site.test/api/bot/pages/show");
  });

  it("inscrit la décision sur un signalement par POST", async () => {
    const fetch = fakeFetch(() =>
      Response.json({
        result: "updated",
        handledAt: "2026-12-09T10:00:00.000Z",
      }),
    );
    const change = {
      reportId: "0b6c1f0e-3c1a-4d2b-9e8f-1a2b3c4d5e6f",
      status: "hidden",
      handledBy: "@modo:matrix.test",
    } as const;

    await expect(
      createBotApi(CONFIG, { fetch }).setReportStatus(change),
    ).resolves.toEqual({
      result: "updated",
      handledAt: new Date("2026-12-09T10:00:00Z"),
    });
    expect(sentRequest(fetch)).toMatchObject({
      url: "https://site.test/api/bot/reports/status",
      method: "POST",
      body: change,
    });
  });

  it("lit un signalement absent de la base", async () => {
    const fetch = fakeFetch(() => Response.json({ result: "not-found" }));

    await expect(
      createBotApi(CONFIG, { fetch }).setReportStatus({
        reportId: "0b6c1f0e-3c1a-4d2b-9e8f-1a2b3c4d5e6f",
        status: "kept",
        handledBy: "@modo:matrix.test",
      }),
    ).resolves.toEqual({ result: "not-found" });
  });

  it.each([{ result: "updated" }, { result: "updated", handledAt: "hier" }])(
    "lève sur une décision sans date lisible : %j",
    async (json) => {
      const fetch = fakeFetch(() => Response.json(json));

      await expect(
        createBotApi(CONFIG, { fetch }).setReportStatus({
          reportId: "0b6c1f0e-3c1a-4d2b-9e8f-1a2b3c4d5e6f",
          status: "kept",
          handledBy: "@modo:matrix.test",
        }),
      ).rejects.toThrow("API du site : réponse inattendue");
    },
  );

  it("inscrit une ligne d'audit par POST", async () => {
    const fetch = fakeFetch(() => new Response(null, { status: 204 }));
    const row = {
      matrixUser: "@modo:matrix.test",
      room: "!equipe:matrix.test",
      tool: "hide_page",
      params: { notebookId: "CC_A", page: "3" },
      outcome: "hidden",
      confirmedBy: "@modo:matrix.test",
    };

    await createBotApi(CONFIG, { fetch }).recordAudit(row);

    expect(sentRequest(fetch)).toMatchObject({
      url: "https://site.test/api/bot/audit",
      method: "POST",
      body: row,
    });
  });

  it("garde le jeton de synchronisation avec l'appareil par PUT, sous sa génération", async () => {
    const fetch = fakeFetch(() => new Response(null, { status: 204 }));

    await expect(
      createBotApi(CONFIG, { fetch }).writeCryptoState(STATE),
    ).resolves.toBe("written");
    expect(sentRequest(fetch)).toMatchObject({
      url: "https://site.test/api/bot/crypto-state",
      method: "PUT",
      body: {
        epoch: 3,
        token: "s2",
        deviceId: "BOTDEVICE",
        store: "c3RvY2s=",
      },
    });
  });

  it("apprend par un 409 qu'un worker plus récent a pris la main", async () => {
    const fetch = fakeFetch(() => new Response(null, { status: 409 }));

    await expect(
      createBotApi(CONFIG, { fetch }).writeCryptoState(STATE),
    ).resolves.toBe("superseded");
  });

  it("inscrit, retire un salon et garde une demande, sous sa génération", async () => {
    const fetch = fakeFetch(() => new Response(null, { status: 204 }));
    const api = createBotApi(CONFIG, { fetch });
    const room = {
      roomId: "!nord:matrix.test",
      approvedBy: "@admin:matrix.test",
      approvedAt: "2026-12-11T09:30:00.000Z",
      mac: "ONww8uKkUYIEndG/vmKyGYTRsQQ499g7poDYKM+cDwM=",
    };
    const request = {
      status: "pending" as const,
      roomId: "!nord:matrix.test",
      inviter: "@alice:matrix.test",
    };

    await expect(api.writeAllowedRoom(3, room)).resolves.toBe("written");
    await expect(api.removeAllowedRoom(3, "!nord:matrix.test")).resolves.toBe(
      "written",
    );
    await expect(api.writeRoomRequest(3, request)).resolves.toBe("written");

    expect(
      fetch.mock.calls.map(([url, init]): unknown[] => [
        url,
        init.method,
        JSON.parse(String(init.body)),
      ]),
    ).toEqual([
      ["https://site.test/api/bot/rooms/allowed", "PUT", { epoch: 3, ...room }],
      [
        "https://site.test/api/bot/rooms/allowed",
        "DELETE",
        { epoch: 3, roomId: "!nord:matrix.test" },
      ],
      [
        "https://site.test/api/bot/rooms/requests",
        "PUT",
        { epoch: 3, ...request },
      ],
    ]);
  });

  it("apprend par un 409 que l'écriture d'un salon est refusée", async () => {
    const fetch = fakeFetch(() => new Response(null, { status: 409 }));

    await expect(
      createBotApi(CONFIG, { fetch }).removeAllowedRoom(3, "!nord:matrix.test"),
    ).resolves.toBe("superseded");
  });

  it("prend une génération par POST", async () => {
    const fetch = fakeFetch(() => Response.json({ epoch: 4 }));

    await expect(createBotApi(CONFIG, { fetch }).claimEpoch()).resolves.toBe(4);
    expect(sentRequest(fetch)).toMatchObject({
      url: "https://site.test/api/bot/epoch",
      method: "POST",
      body: {},
    });
  });

  it.each([{ epoch: "4" }, { epoch: 0 }, {}, null])(
    "refuse une génération inattendue (%j)",
    async (json) => {
      const fetch = fakeFetch(() => Response.json(json));

      await expect(
        createBotApi(CONFIG, { fetch }).claimEpoch(),
      ).rejects.toThrow("API du site : réponse inattendue");
    },
  );

  it("demande les URL signées d'un dépôt par POST", async () => {
    const fetch = fakeFetch(() =>
      Response.json({
        delivery: "delivery-2026-12-10-0931.zip",
        upload_url: "https://s3.example.test/put",
        report_url: "https://s3.example.test/get",
        expires_at: "2026-12-10T09:46:00.000Z",
      }),
    );

    await expect(
      createBotApi(CONFIG, { fetch }).offerDelivery(),
    ).resolves.toEqual({
      kind: "offered",
      delivery: "delivery-2026-12-10-0931.zip",
      uploadUrl: "https://s3.example.test/put",
      reportUrl: "https://s3.example.test/get",
    });
    expect(sentRequest(fetch)).toMatchObject({
      url: "https://site.test/api/bot/deliveries",
      method: "POST",
      body: {},
    });
  });

  it("lit un 409 comme un dépôt de la minute déjà pris", async () => {
    const fetch = fakeFetch(() =>
      Response.json({ error: "déjà pris" }, { status: 409 }),
    );

    await expect(
      createBotApi(CONFIG, { fetch }).offerDelivery(),
    ).resolves.toEqual({ kind: "taken" });
  });

  it.each([
    {
      delivery: "d.zip",
      upload_url: "ftp://s3.test/put",
      report_url: "https://s3.test/get",
    },
    { delivery: "d.zip", upload_url: "https://s3.test/put" },
    { upload_url: "https://s3.test/put", report_url: "https://s3.test/get" },
    null,
  ])("refuse une offre de dépôt inattendue (%j)", async (json) => {
    const fetch = fakeFetch(() => Response.json(json));

    await expect(
      createBotApi(CONFIG, { fetch }).offerDelivery(),
    ).rejects.toThrow("API du site : réponse inattendue");
  });

  it("signale un dépôt par POST", async () => {
    const fetch = fakeFetch(() =>
      Response.json({ status: "accepted" }, { status: 202 }),
    );

    await createBotApi(CONFIG, { fetch }).notifyDelivery();

    expect(sentRequest(fetch)).toMatchObject({
      url: "https://site.test/api/bot/deliveries/notify",
      method: "POST",
      body: {},
    });
  });

  it("échoue avec le statut seul, sans le jeton ni la réponse", async () => {
    const fetch = fakeFetch(
      () => new Response("détail interne jeton-api-fictif", { status: 503 }),
    );

    await expect(
      createBotApi(CONFIG, { fetch }).writeCryptoState(STATE),
    ).rejects.toThrow(/^API du site en 503$/);
  });

  it.each([{ result: "supprimée" }, { autre: "hidden" }, null, "hidden"])(
    "refuse une réponse inattendue (%j)",
    async (json) => {
      const fetch = fakeFetch(() => Response.json(json));

      await expect(
        createBotApi(CONFIG, { fetch }).hidePage("CC_A", 3),
      ).rejects.toThrow("API du site : réponse inattendue");
    },
  );

  it.each(["site.test", "ftp://site.test", ""])(
    "refuse une adresse qui n'est pas http(s) (%j)",
    (baseUrl) => {
      expect(() =>
        createBotApi(
          { ...CONFIG, baseUrl },
          { fetch: fakeFetch(Response.error) },
        ),
      ).toThrow("BOT_API_URL doit être une URL http(s)");
    },
  );
});
