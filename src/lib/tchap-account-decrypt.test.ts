import { expect, it, vi } from "vitest";
import type { Fetch } from "./tchap";
import { type EventDecryptor, fetchEvent, fetchThread } from "./tchap-account";

const CONFIG = {
  homeserverUrl: "https://matrix.test/",
  accessToken: "jeton-fictif",
};

// Un faux appareil : le clair d'un événement chiffré est dans son
// `ciphertext`, sauf pour `$illisible`. Il note le salon de chaque appel.
function sealedDevice(rooms: string[]): EventDecryptor {
  return {
    async decryptEvent(roomId, event) {
      rooms.push(roomId);
      if (event.type !== "m.room.encrypted") return event;
      if (event.event_id === "$illisible") return undefined;
      const content: unknown = event.content;
      const clear =
        typeof content === "object" &&
        content !== null &&
        "ciphertext" in content
          ? content.ciphertext
          : undefined;
      return { ...event, type: "m.room.message", content: clear };
    },
  };
}

function encrypted(eventId: string, body: string) {
  return {
    type: "m.room.encrypted",
    event_id: eventId,
    sender: "@modo:matrix.test",
    content: { ciphertext: { msgtype: "m.text", body } },
  };
}

it("déchiffre un événement d'un salon chiffré, et lève s'il reste illisible", async () => {
  const rooms: string[] = [];
  const device = sealedDevice(rooms);
  const fetch = vi.fn<Fetch>(async (url) =>
    Response.json(
      url.endsWith("illisible")
        ? encrypted("$illisible", "?")
        : encrypted("$racine", "Signalement"),
    ),
  );

  await expect(
    fetchEvent(CONFIG, "!chiffre:matrix.test", "$racine", device, { fetch }),
  ).resolves.toEqual({
    eventId: "$racine",
    sender: "@modo:matrix.test",
    content: { msgtype: "m.text", body: "Signalement" },
  });
  await expect(
    fetchEvent(CONFIG, "!chiffre:matrix.test", "$illisible", device, {
      fetch,
    }),
  ).rejects.toThrow("Tchap : événement indéchiffrable");
  expect(rooms).toEqual(["!chiffre:matrix.test", "!chiffre:matrix.test"]);
});

it("déchiffre les réponses d'un fil chiffré et écarte celles qui restent illisibles", async () => {
  const rooms: string[] = [];
  const fetch = vi.fn<Fetch>(async () =>
    Response.json({
      chunk: [
        encrypted("$deux", "tu peux détailler ?"),
        encrypted("$illisible", "?"),
        encrypted("$un", "Il y a 2 cahiers."),
      ],
    }),
  );

  await expect(
    fetchThread(
      CONFIG,
      "!chiffre:matrix.test",
      "$racine",
      12,
      sealedDevice(rooms),
      { fetch },
    ),
  ).resolves.toEqual([
    {
      eventId: "$un",
      sender: "@modo:matrix.test",
      content: { msgtype: "m.text", body: "Il y a 2 cahiers." },
    },
    {
      eventId: "$deux",
      sender: "@modo:matrix.test",
      content: { msgtype: "m.text", body: "tu peux détailler ?" },
    },
  ]);
  expect(new Set(rooms)).toEqual(new Set(["!chiffre:matrix.test"]));
});
