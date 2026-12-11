import { describe, expect, it, vi } from "vitest";
import type { Fetch } from "../lib/tchap";
import type { MatrixEvent } from "../lib/tchap-account";
import { type SyncDevice, parseCryptoChanges, syncOnce } from "./matrix-sync";
import { NO_CRYPTO_CHANGES } from "./test-bot-deps";

const ACCOUNT = {
  homeserverUrl: "https://matrix.test/",
  accessToken: "jeton-fictif",
};
const ROOM = "!chiffre:matrix.test";

const ROOM_KEY = {
  type: "m.room.encrypted",
  sender: "@alice:matrix.test",
  content: { algorithm: "m.olm.v1.curve25519-aes-sha2" },
};

describe("parseCryptoChanges", () => {
  it("accepte une réponse sans clé", () => {
    expect(parseCryptoChanges({ next_batch: "s1" })).toEqual(NO_CRYPTO_CHANGES);
  });

  it("lit les messages entre appareils, les appareils changés et les compteurs de clés", () => {
    expect(
      parseCryptoChanges({
        next_batch: "s2",
        to_device: { events: [ROOM_KEY, "pas un événement"] },
        device_lists: {
          changed: ["@alice:matrix.test", 3],
          left: ["@bob:matrix.test"],
        },
        device_one_time_keys_count: { signed_curve25519: 49, autre: "x" },
        device_unused_fallback_key_types: ["signed_curve25519"],
      }),
    ).toEqual({
      toDeviceEvents: [ROOM_KEY],
      changedUserIds: ["@alice:matrix.test"],
      leftUserIds: ["@bob:matrix.test"],
      oneTimeKeyCounts: { signed_curve25519: 49 },
      unusedFallbackKeyTypes: ["signed_curve25519"],
      roomStates: {},
    });
  });

  it("lit une liste de clés de secours vide, et ignore des champs mal formés", () => {
    expect(
      parseCryptoChanges({
        next_batch: "s2",
        to_device: { events: {} },
        device_lists: [],
        device_one_time_keys_count: [],
        device_unused_fallback_key_types: [],
      }),
    ).toEqual({ ...NO_CRYPTO_CHANGES, unusedFallbackKeyTypes: [] });
  });
});

function sealed(eventId: string, body: string): MatrixEvent {
  return {
    type: "m.room.encrypted",
    event_id: eventId,
    sender: "@alice:matrix.test",
    content: { ciphertext: body },
  };
}

// Un appareil qui ne sait déchiffrer qu'après avoir reçu la clé du salon, et
// jamais `$illisible`. `trace` garde l'ordre des appels.
function tracedDevice(trace: unknown[]): SyncDevice {
  let hasRoomKey = false;
  return {
    async receiveSync(changes) {
      trace.push(["receive", changes.toDeviceEvents.length]);
      hasRoomKey = changes.toDeviceEvents.length > 0;
    },
    async decryptEvent(roomId, event) {
      trace.push(["decrypt", roomId, event.event_id]);
      if (event.type !== "m.room.encrypted") return event;
      const { content } = event;
      if (!hasRoomKey || event.event_id === "$illisible") return undefined;
      const body =
        typeof content === "object" &&
        content !== null &&
        "ciphertext" in content
          ? content.ciphertext
          : undefined;
      return {
        ...event,
        type: "m.room.message",
        content: { msgtype: "m.text", body },
      };
    },
  };
}

function syncResponse(rooms: Record<string, unknown>): Fetch {
  return vi.fn<Fetch>(async () =>
    Response.json({
      next_batch: "s3",
      to_device: { events: [ROOM_KEY] },
      rooms: { join: rooms, invite: { "!invite:matrix.test": {} } },
    }),
  );
}

function message(eventId: string, body: string) {
  return {
    kind: "message",
    roomId: ROOM,
    eventId,
    sender: "@alice:matrix.test",
    body,
    formattedBody: undefined,
    mentionedUserIds: [],
    threadRootId: undefined,
  };
}

describe("syncOnce, dans un salon chiffré", () => {
  it("passe les clés du lot à l'appareil avant de déchiffrer ses événements, dans l'ordre, et écarte un événement illisible", async () => {
    const trace: unknown[] = [];
    const fetch = syncResponse({
      [ROOM]: {
        timeline: {
          events: [
            sealed("$un", "Bonjour"),
            sealed("$illisible", "?"),
            {
              type: "m.room.message",
              event_id: "$deux",
              sender: "@alice:matrix.test",
              content: { msgtype: "m.text", body: "En clair" },
            },
            sealed("$trois", "Au revoir"),
          ],
        },
      },
    });

    const batch = await syncOnce(ACCOUNT, "s2", tracedDevice(trace), {
      fetch,
      timeoutMs: 30_000,
    });

    expect(batch).toEqual({
      nextBatch: "s3",
      events: [
        message("$un", "Bonjour"),
        message("$deux", "En clair"),
        message("$trois", "Au revoir"),
      ],
      invites: [
        {
          roomId: "!invite:matrix.test",
          inviter: undefined,
          name: undefined,
          encrypted: false,
        },
      ],
      leftRoomIds: [],
    });
    expect(trace).toEqual([
      ["receive", 1],
      ["decrypt", ROOM, "$un"],
      ["decrypt", ROOM, "$illisible"],
      ["decrypt", ROOM, "$deux"],
      ["decrypt", ROOM, "$trois"],
    ]);
  });

  it("laisse passer des salons ou des chronologies mal formés sans les déchiffrer", async () => {
    const trace: unknown[] = [];
    const fetch = syncResponse({
      "!vide:matrix.test": "pas un salon",
      "!sans-chronologie:matrix.test": {},
      [ROOM]: { timeline: { events: ["pas un événement"] } },
    });

    const batch = await syncOnce(ACCOUNT, "s2", tracedDevice(trace), {
      fetch,
      timeoutMs: 30_000,
    });

    expect(batch.events).toEqual([]);
    expect(trace).toEqual([["receive", 1]]);
  });

  it("lève sur une réponse illisible, sans rien passer à l'appareil", async () => {
    const trace: unknown[] = [];
    const fetch = vi.fn<Fetch>(async () => Response.json(["pas un lot"]));

    await expect(
      syncOnce(ACCOUNT, "s2", tracedDevice(trace), {
        fetch,
        timeoutMs: 30_000,
      }),
    ).rejects.toThrow("Tchap : réponse de synchronisation invalide");
    expect(trace).toEqual([]);
  });
});
