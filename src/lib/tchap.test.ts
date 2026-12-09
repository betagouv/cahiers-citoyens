import { describe, expect, it, vi } from "vitest";
import { type Fetch, parseTchapConfig, sendTchapMessage } from "./tchap";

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

describe("sendTchapMessage", () => {
  it("poste un m.text dans le salon avec le jeton du compte de service", async () => {
    const fetch = vi.fn<Fetch>(() =>
      Promise.resolve(new Response("{}", { status: 200 })),
    );

    await sendTchapMessage(CONFIG, "Bonjour", { fetch, txnId: "txn/1" });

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
      sendTchapMessage(CONFIG, "Bonjour", { fetch, txnId: "1" }),
    ).rejects.toThrow(/^Tchap en 403$/);
  });
});
