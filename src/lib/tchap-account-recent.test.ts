import { describe, expect, it, vi } from "vitest";
import type { Fetch } from "./tchap";
import { type EventDecryptor, fetchRecent } from "./tchap-account";

const CONFIG = {
  homeserverUrl: "https://matrix.test/",
  accessToken: "jeton-fictif",
};

// Le clair d'un événement chiffré est dans son `ciphertext`, sauf pour
// `$illisible`.
const DEVICE: EventDecryptor = {
  async decryptEvent(_roomId, event) {
    if (event.type !== "m.room.encrypted") return event;
    if (event.event_id === "$illisible") return undefined;
    const content: unknown = event.content;
    const clear =
      typeof content === "object" && content !== null && "ciphertext" in content
        ? content.ciphertext
        : undefined;
    return { ...event, type: "m.room.message", content: clear };
  },
};

describe("fetchRecent", () => {
  it("relit les derniers messages du salon dans l'ordre chronologique, déchiffrés", async () => {
    const fetch = vi.fn<Fetch>(async () =>
      Response.json({
        chunk: [
          {
            type: "m.room.encrypted",
            event_id: "$deux",
            sender: "@admin:matrix.test",
            content: { ciphertext: { msgtype: "m.text", body: "Et hier ?" } },
          },
          {
            type: "m.room.encrypted",
            event_id: "$illisible",
            sender: "@admin:matrix.test",
            content: {},
          },
          {
            type: "m.room.message",
            event_id: "$un",
            sender: "@bot:matrix.test",
            content: { msgtype: "m.text", body: "12 cahiers." },
          },
        ],
        start: "t2",
        end: "t1",
      }),
    );

    await expect(
      fetchRecent(CONFIG, "!prive:matrix.test", 12, DEVICE, { fetch }),
    ).resolves.toEqual([
      {
        eventId: "$un",
        sender: "@bot:matrix.test",
        content: { msgtype: "m.text", body: "12 cahiers." },
      },
      {
        eventId: "$deux",
        sender: "@admin:matrix.test",
        content: { msgtype: "m.text", body: "Et hier ?" },
      },
    ]);

    const [[url, init]] = fetch.mock.calls;
    expect(url).toBe(
      "https://matrix.test/_matrix/client/v3/rooms/!prive%3Amatrix.test/messages?dir=b&limit=12&filter=%7B%22types%22%3A%5B%22m.room.message%22%2C%22m.room.encrypted%22%5D%7D",
    );
    expect(init).toMatchObject({
      method: "GET",
      headers: { authorization: "Bearer jeton-fictif" },
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("lève sur une réponse en erreur, sans le jeton", async () => {
    const fetch = vi.fn<Fetch>(async () => new Response(null, { status: 403 }));

    await expect(
      fetchRecent(CONFIG, "!prive:matrix.test", 12, DEVICE, { fetch }),
    ).rejects.toThrow(/^Tchap en 403$/);
  });
});
