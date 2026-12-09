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

  it("garde le jeton de synchronisation par PUT", async () => {
    const fetch = fakeFetch(() => new Response(null, { status: 204 }));

    await createBotApi(CONFIG, { fetch }).writeSyncToken("s2");

    expect(sentRequest(fetch)).toMatchObject({
      url: "https://site.test/api/bot/sync-token",
      method: "PUT",
      body: { value: "s2" },
    });
  });

  it("échoue avec le statut seul, sans le jeton ni la réponse", async () => {
    const fetch = fakeFetch(
      () => new Response("détail interne jeton-api-fictif", { status: 503 }),
    );

    await expect(
      createBotApi(CONFIG, { fetch }).writeSyncToken("s2"),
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
