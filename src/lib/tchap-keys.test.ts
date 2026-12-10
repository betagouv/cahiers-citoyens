import { describe, expect, it, vi } from "vitest";
import type { Fetch } from "./tchap";
import { type KeysRequest, sendKeysRequest } from "./tchap-keys";

const ACCOUNT = {
  homeserverUrl: "https://matrix.test/",
  accessToken: "jeton-fictif",
};

describe("sendKeysRequest", () => {
  it.each<[KeysRequest, string, string]>([
    [
      { kind: "keys-upload", body: "{}" },
      "POST",
      "/_matrix/client/v3/keys/upload",
    ],
    [
      { kind: "keys-query", body: "{}" },
      "POST",
      "/_matrix/client/v3/keys/query",
    ],
    [
      { kind: "keys-claim", body: "{}" },
      "POST",
      "/_matrix/client/v3/keys/claim",
    ],
    [
      { kind: "signature-upload", body: "{}" },
      "POST",
      "/_matrix/client/v3/keys/signatures/upload",
    ],
    [
      { kind: "to-device", eventType: "m.room_key", txnId: "t/1", body: "{}" },
      "PUT",
      "/_matrix/client/v3/sendToDevice/m.room_key/t%2F1",
    ],
  ])(
    "envoie %j en %s %s et rend la réponse telle quelle",
    async (request, method, path) => {
      const fetch = vi.fn<Fetch>(async () =>
        Response.json({ one_time_key_counts: { signed_curve25519: 50 } }),
      );

      await expect(sendKeysRequest(ACCOUNT, request, { fetch })).resolves.toBe(
        '{"one_time_key_counts":{"signed_curve25519":50}}',
      );

      const [[url, init]] = fetch.mock.calls;
      expect(url).toBe(`https://matrix.test${path}`);
      expect(init).toMatchObject({
        method,
        headers: {
          authorization: "Bearer jeton-fictif",
          "content-type": "application/json",
        },
        body: "{}",
      });
      expect(init.signal).toBeInstanceOf(AbortSignal);
    },
  );

  it("lève sur une réponse en erreur, sans le jeton", async () => {
    const fetch = vi.fn<Fetch>(async () => new Response(null, { status: 400 }));

    await expect(
      sendKeysRequest(ACCOUNT, { kind: "keys-upload", body: "{}" }, { fetch }),
    ).rejects.toThrow(/^Tchap en 400$/);
  });
});
