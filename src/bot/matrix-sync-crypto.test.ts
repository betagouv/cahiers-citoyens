import { describe, expect, it } from "vitest";
import { parseSyncResponse } from "./matrix-sync";
import { NO_CRYPTO_CHANGES } from "./test-bot-deps";

describe("parseSyncResponse, pour l'appareil de chiffrement", () => {
  it("accepte une réponse sans salon ni clé", () => {
    expect(parseSyncResponse({ next_batch: "s1" })).toEqual({
      nextBatch: "s1",
      events: [],
      invitedRoomIds: [],
      crypto: NO_CRYPTO_CHANGES,
    });
    expect(
      parseSyncResponse({ next_batch: "s1", rooms: { join: [] } }).events,
    ).toEqual([]);
  });

  it("lit les messages entre appareils, les appareils changés et les compteurs de clés", () => {
    const roomKey = {
      type: "m.room.encrypted",
      sender: "@alice:matrix.test",
      content: { algorithm: "m.olm.v1.curve25519-aes-sha2" },
    };

    expect(
      parseSyncResponse({
        next_batch: "s2",
        to_device: { events: [roomKey, "pas un événement"] },
        device_lists: {
          changed: ["@alice:matrix.test", 3],
          left: ["@bob:matrix.test"],
        },
        device_one_time_keys_count: { signed_curve25519: 49, autre: "x" },
        device_unused_fallback_key_types: ["signed_curve25519"],
      }).crypto,
    ).toEqual({
      toDeviceEvents: [roomKey],
      changedUserIds: ["@alice:matrix.test"],
      leftUserIds: ["@bob:matrix.test"],
      oneTimeKeyCounts: { signed_curve25519: 49 },
      unusedFallbackKeyTypes: ["signed_curve25519"],
    });
  });

  it("lit une liste de clés de secours vide, et ignore des champs mal formés", () => {
    expect(
      parseSyncResponse({
        next_batch: "s2",
        to_device: { events: {} },
        device_lists: [],
        device_one_time_keys_count: [],
        device_unused_fallback_key_types: [],
      }).crypto,
    ).toEqual({ ...NO_CRYPTO_CHANGES, unusedFallbackKeyTypes: [] });
  });
});
