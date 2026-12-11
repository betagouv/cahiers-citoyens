import { IDBFactory } from "fake-indexeddb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BotEvent } from "./bot-deps";
import { type BotDevice, openBotDevice } from "./crypto-device";
import type { SyncCryptoChanges } from "./matrix-sync";
import {
  ALICE,
  type PublishedKeys,
  aliceInRoom,
  isPublishedKeys,
} from "./test-alice";

const BOT = { userId: "@bot:matrix.test", deviceId: "BOTDEVICE" };
const ROOM = "!chiffre:matrix.test";

const SYNCED: SyncCryptoChanges = {
  toDeviceEvents: [],
  changedUserIds: [],
  leftUserIds: [],
  oneTimeKeyCounts: { signed_curve25519: 50 },
  unusedFallbackKeyTypes: ["signed_curve25519"],
  roomStates: {},
};

beforeEach(() => {
  vi.stubGlobal("indexedDB", new IDBFactory());
});

// Doli neuf, ses clés publiées.
async function openDoli(): Promise<{
  device: BotDevice;
  published: PublishedKeys;
  lines: BotEvent[];
}> {
  const lines: BotEvent[] = [];
  const uploads: unknown[] = [];
  const device = await openBotDevice(BOT, "phrase-fictive", undefined, {
    async sendKeysRequest(request) {
      if (request.kind === "keys-upload") {
        uploads.push(JSON.parse(request.body));
      }
      return JSON.stringify({
        one_time_key_counts: { signed_curve25519: 50 },
        device_keys: {},
        failures: {},
      });
    },
    fetchStateContent: async () => undefined,
    fetchMembers: async () => [],
    log: (line) => lines.push(line),
  });
  await device.receiveSync({ ...SYNCED, oneTimeKeyCounts: {} });
  const [published] = uploads.filter(isPublishedKeys);
  return { device, published, lines };
}

const QUESTION = {
  msgtype: "m.text",
  body: "Bonjour Doli",
  "m.relates_to": { rel_type: "m.thread", event_id: "$racine" },
};

describe("openBotDevice, dans un salon chiffré", () => {
  it("déchiffre un message d'Alice une fois la clé du salon reçue", async () => {
    const { device, published, lines } = await openDoli();
    const alice = await aliceInRoom(ROOM, BOT, published);
    const event = await alice.encrypt("$q", QUESTION);

    await device.receiveSync({
      ...SYNCED,
      toDeviceEvents: alice.roomKeyEvents,
    });

    await expect(device.decryptEvent(ROOM, event)).resolves.toEqual({
      type: "m.room.message",
      event_id: "$q",
      sender: ALICE,
      origin_server_ts: 1_765_360_000_000,
      room_id: ROOM,
      content: QUESTION,
      unsigned: {},
    });
    expect(lines).toEqual([]);
  });

  it("garde la clé du salon dans son instantané : après un redémarrage, il déchiffre encore", async () => {
    const { device, published } = await openDoli();
    const alice = await aliceInRoom(ROOM, BOT, published);
    await device.receiveSync({
      ...SYNCED,
      toDeviceEvents: alice.roomKeyEvents,
    });
    const { store } = await device.snapshot();

    vi.stubGlobal("indexedDB", new IDBFactory());
    const restarted = await openBotDevice(BOT, "phrase-fictive", store, {
      sendKeysRequest: async () => "{}",
      fetchStateContent: async () => undefined,
      fetchMembers: async () => [],
      log: () => {},
    });
    const event = await alice.encrypt("$apres", QUESTION);

    await expect(restarted.decryptEvent(ROOM, event)).resolves.toMatchObject({
      type: "m.room.message",
      content: QUESTION,
    });
  });

  it("garde dans son instantané qu'un salon est chiffré : après un redémarrage, il le sait sans relire son état", async () => {
    const { device } = await openDoli();
    await device.receiveSync({
      ...SYNCED,
      roomStates: {
        [ROOM]: {
          encryption: {
            algorithm: "m.megolm.v1.aes-sha2",
            rotationPeriodMs: undefined,
            rotationPeriodMessages: undefined,
          },
        },
      },
    });
    const { store } = await device.snapshot();

    vi.stubGlobal("indexedDB", new IDBFactory());
    const fetchStateContent = vi.fn(async () => undefined);
    const restarted = await openBotDevice(BOT, "phrase-fictive", store, {
      sendKeysRequest: async () => "{}",
      fetchStateContent,
      fetchMembers: async () => [],
      log: () => {},
    });

    await expect(restarted.resolveRoom(ROOM)).resolves.toMatchObject({
      kind: "encrypted",
    });
    expect(fetchStateContent).not.toHaveBeenCalled();
  });

  it("rend tel quel un événement en clair", async () => {
    const { device } = await openDoli();
    const event = { type: "m.room.message", event_id: "$c", content: {} };

    await expect(device.decryptEvent(ROOM, event)).resolves.toBe(event);
  });

  it("journalise sans le contenu un message dont il n'a pas la clé, et l'écarte", async () => {
    const { device, published, lines } = await openDoli();
    const alice = await aliceInRoom(ROOM, BOT, published);
    const event = await alice.encrypt("$sans-cle", QUESTION);

    await expect(device.decryptEvent(ROOM, event)).resolves.toBeUndefined();
    const malformed = { type: "m.room.encrypted", event_id: "$x", content: {} };
    await expect(device.decryptEvent(ROOM, malformed)).resolves.toBeUndefined();
    await expect(
      device.decryptEvent("pas-un-salon", event),
    ).resolves.toBeUndefined();
    expect(lines).toEqual([
      {
        event: "bot.decrypt-failed",
        room: ROOM,
        eventId: "$sans-cle",
        reason: "MissingRoomKey",
      },
      {
        event: "bot.decrypt-failed",
        room: ROOM,
        eventId: "$x",
        reason: "UnableToDecrypt",
      },
      {
        event: "bot.decrypt-failed",
        room: "pas-un-salon",
        eventId: "$sans-cle",
        reason: "leading sigil is incorrect or missing",
      },
    ]);
  });
});
