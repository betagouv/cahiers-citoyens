import { describe, expect, it, vi } from "vitest";
import {
  type Fetch,
  type TchapMessageContent,
  parseTchapAccount,
  parseTchapConfig,
  sendTchapMessage,
  uploadTchapMedia,
} from "./tchap";

const CONFIG = {
  homeserverUrl: "https://matrix.test/",
  accessToken: "jeton-fictif",
  roomId: "!salon:matrix.test",
};

describe("parseTchapConfig", () => {
  it("lit les trois variables", () => {
    expect(
      parseTchapConfig({
        TCHAP_HOMESERVER_URL: "https://matrix.test/",
        TCHAP_ACCESS_TOKEN: " jeton-fictif ",
        TCHAP_ROOM_ID: "!salon:matrix.test",
      }),
    ).toEqual(CONFIG);
  });

  it.each(["TCHAP_HOMESERVER_URL", "TCHAP_ACCESS_TOKEN", "TCHAP_ROOM_ID"])(
    "renvoie undefined sans %s",
    (name) => {
      const env: Record<string, string | undefined> = {
        TCHAP_HOMESERVER_URL: "https://matrix.test",
        TCHAP_ACCESS_TOKEN: "jeton-fictif",
        TCHAP_ROOM_ID: "!salon:matrix.test",
      };
      expect(parseTchapConfig({ ...env, [name]: undefined })).toBeUndefined();
      expect(parseTchapConfig({ ...env, [name]: " " })).toBeUndefined();
    },
  );
});

describe("parseTchapAccount", () => {
  it("lit le serveur et le jeton, sans exiger de salon", () => {
    expect(
      parseTchapAccount({
        TCHAP_HOMESERVER_URL: " https://matrix.test ",
        TCHAP_ACCESS_TOKEN: "jeton-fictif",
      }),
    ).toEqual({
      homeserverUrl: "https://matrix.test",
      accessToken: "jeton-fictif",
    });
  });

  it("renvoie undefined sans jeton", () => {
    expect(
      parseTchapAccount({ TCHAP_HOMESERVER_URL: "https://matrix.test" }),
    ).toBeUndefined();
  });
});

describe("sendTchapMessage", () => {
  it("poste un m.text dans le salon avec le jeton du compte de service", async () => {
    const fetch = vi.fn<Fetch>(() =>
      Promise.resolve(Response.json({ event_id: "$envoye" })),
    );

    await expect(
      sendTchapMessage(
        CONFIG,
        { msgtype: "m.text", body: "Bonjour" },
        { fetch, txnId: "txn/1" },
      ),
    ).resolves.toBe("$envoye");

    const [[url, init]] = fetch.mock.calls;
    expect(url).toBe(
      "https://matrix.test/_matrix/client/v3/rooms/!salon%3Amatrix.test/send/m.room.message/txn%2F1",
    );
    expect(init).toMatchObject({
      method: "PUT",
      headers: {
        authorization: "Bearer jeton-fictif",
        "content-type": "application/json",
      },
    });
    expect(JSON.parse(String(init.body))).toEqual({
      msgtype: "m.text",
      body: "Bonjour",
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("lève sur une réponse en erreur, sans le jeton", async () => {
    const fetch = vi.fn<Fetch>(() =>
      Promise.resolve(new Response(null, { status: 403 })),
    );

    await expect(
      sendTchapMessage(
        CONFIG,
        { msgtype: "m.text", body: "Bonjour" },
        { fetch, txnId: "1" },
      ),
    ).rejects.toThrow(/^Tchap en 403$/);
  });

  it.each([
    ["sans identifiant", {}],
    ["à l'identifiant mal typé", { event_id: 3 }],
    ["au corps null", null],
  ])("lève sur une réponse %s", async (_case, body) => {
    const fetch = vi.fn<Fetch>(() => Promise.resolve(Response.json(body)));

    await expect(
      sendTchapMessage(
        CONFIG,
        { msgtype: "m.text", body: "Bonjour" },
        { fetch, txnId: "1" },
      ),
    ).rejects.toThrow(/^Tchap : réponse d'envoi invalide$/);
  });

  it("poste un m.image qui cite le média déposé", async () => {
    const fetch = vi.fn<Fetch>(() =>
      Promise.resolve(Response.json({ event_id: "$envoye" })),
    );
    const content: TchapMessageContent = {
      msgtype: "m.image",
      body: "CC_A-page-3.jpg",
      url: "mxc://matrix.test/abc",
      info: { mimetype: "image/jpeg", size: 3, w: 800, h: 1200 },
    };

    await sendTchapMessage(CONFIG, content, { fetch, txnId: "2" });

    const [[, init]] = fetch.mock.calls;
    expect(JSON.parse(String(init.body))).toEqual({
      msgtype: "m.image",
      body: "CC_A-page-3.jpg",
      url: "mxc://matrix.test/abc",
      info: { mimetype: "image/jpeg", size: 3, w: 800, h: 1200 },
    });
  });
});

describe("sendTchapMessage dans un fil", () => {
  it("répond dans le fil en citant le message", async () => {
    const fetch = vi.fn<Fetch>(() =>
      Promise.resolve(Response.json({ event_id: "$envoye" })),
    );

    await sendTchapMessage(
      CONFIG,
      {
        msgtype: "m.text",
        body: "Bonjour",
        "m.relates_to": {
          rel_type: "m.thread",
          event_id: "$racine",
          is_falling_back: true,
          "m.in_reply_to": { event_id: "$question" },
        },
      },
      { fetch, txnId: "3" },
    );

    const [[, init]] = fetch.mock.calls;
    expect(JSON.parse(String(init.body))).toEqual({
      msgtype: "m.text",
      body: "Bonjour",
      "m.relates_to": {
        rel_type: "m.thread",
        event_id: "$racine",
        is_falling_back: true,
        "m.in_reply_to": { event_id: "$question" },
      },
    });
  });
});

describe("uploadTchapMedia", () => {
  const MEDIA = {
    bytes: new Uint8Array([1, 2, 3]),
    contentType: "image/png",
    filename: "CC A/page 3.png",
  };

  it("dépose les octets et renvoie l'adresse mxc://", async () => {
    const fetch = vi.fn<Fetch>(() =>
      Promise.resolve(Response.json({ content_uri: "mxc://matrix.test/abc" })),
    );

    await expect(uploadTchapMedia(CONFIG, MEDIA, { fetch })).resolves.toBe(
      "mxc://matrix.test/abc",
    );

    const [[url, init]] = fetch.mock.calls;
    expect(url).toBe(
      "https://matrix.test/_matrix/media/v3/upload?filename=CC%20A%2Fpage%203.png",
    );
    expect(init).toMatchObject({
      method: "POST",
      headers: {
        authorization: "Bearer jeton-fictif",
        "content-type": "image/png",
      },
    });
    expect(init.body).toEqual(new Uint8Array([1, 2, 3]));
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("lève sur une réponse en erreur, sans le jeton", async () => {
    const fetch = vi.fn<Fetch>(() =>
      Promise.resolve(new Response(null, { status: 413 })),
    );

    await expect(uploadTchapMedia(CONFIG, MEDIA, { fetch })).rejects.toThrow(
      /^Tchap en 413$/,
    );
  });

  it.each([
    ["sans content_uri", {}],
    ["avec un content_uri non textuel", { content_uri: 42 }],
    ["avec un content_uri hors mxc://", { content_uri: "https://x.test/a" }],
    ["avec un corps null", null],
  ])("lève sur une réponse %s", async (_case, json) => {
    const fetch = vi.fn<Fetch>(() => Promise.resolve(Response.json(json)));

    await expect(uploadTchapMedia(CONFIG, MEDIA, { fetch })).rejects.toThrow(
      "Tchap : réponse d'envoi de média invalide",
    );
  });

  it("lève sur une réponse qui n'est pas du JSON", async () => {
    const fetch = vi.fn<Fetch>(() => Promise.resolve(new Response("<html>")));

    await expect(uploadTchapMedia(CONFIG, MEDIA, { fetch })).rejects.toThrow(
      SyntaxError,
    );
  });
});
