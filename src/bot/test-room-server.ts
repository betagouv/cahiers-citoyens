import {
  DeviceId,
  OlmMachine,
  UserId,
} from "@matrix-org/matrix-sdk-crypto-wasm";
import type { MatrixEvent } from "../lib/tchap-account";
import type { RoomMember } from "../lib/tchap-room";
import type { BotEvent } from "./bot-deps";
import type { RoomDeps, RoomTarget } from "./room-crypto";
import { MEGOLM, type RoomEncryptionConfig } from "./room-state";
import {
  ALICE,
  ALICE_DEVICE,
  type Alice,
  type KeyDirectory,
  type PublishedKeys,
  aliceInRoom,
  claimAnswer,
  publishKeys,
  queryAnswer,
} from "./test-alice";

// Doli et Alice dans un salon chiffré, avec le vrai `OlmMachine` des deux
// côtés, face à un serveur Matrix factice.

export const BOT = { userId: "@bot:matrix.test", deviceId: "BOTDEVICE" };
export const ROOM = "!chiffre:matrix.test";
export const PLAIN = "!clair:matrix.test";

export const MEMBERS: RoomMember[] = [
  { userId: BOT.userId, membership: "join" },
  { userId: ALICE, membership: "join" },
  // Un compte sans appareil de chiffrement.
  { userId: "@carol:matrix.test", membership: "join" },
];

export const REPLY = {
  msgtype: "m.text",
  body: "Bonjour Alice",
  "m.relates_to": {
    rel_type: "m.thread",
    event_id: "$racine",
    is_falling_back: true,
    "m.in_reply_to": { event_id: "$q" },
  },
};

export interface Server extends RoomDeps {
  trace: unknown[];
  lines: BotEvent[];
  toDevice: { eventType: string; body: unknown }[];
}

// Le serveur Matrix vu de l'appareil de Doli : `state` tient lieu de l'état
// des salons, par salon puis par type ; Doli, Alice et `others` y ont publié
// leurs clés.
export function fakeServer(
  { alice, published }: { alice: Alice; published: PublishedKeys },
  state: Record<string, Record<string, Record<string, unknown>>>,
  members: RoomMember[] = MEMBERS,
  others: KeyDirectory = {},
): Server {
  const directory = {
    ...others,
    [ALICE]: { [ALICE_DEVICE]: alice.published },
    [BOT.userId]: { [BOT.deviceId]: published },
  };
  const server: Server = {
    trace: [],
    lines: [],
    toDevice: [],
    async sendKeysRequest(request) {
      server.trace.push(request.kind);
      if (request.kind === "to-device") {
        const { eventType, body } = request;
        server.toDevice.push({ eventType, body: JSON.parse(body) });
      }
      if (request.kind === "keys-query") {
        return JSON.stringify(queryAnswer(request.body, directory));
      }
      if (request.kind === "keys-claim") {
        return JSON.stringify(claimAnswer(request.body, directory));
      }
      return "{}";
    },
    async fetchStateContent(roomId, eventType) {
      server.trace.push(["state", roomId, eventType]);
      return state[roomId]?.[eventType];
    },
    async fetchMembers(roomId) {
      server.trace.push(["members", roomId]);
      return members;
    },
    log: (line) => server.lines.push(line),
  };
  return server;
}

// Doli neuf, ses clés publiées, et Alice qui lui a envoyé la clé du salon.
export async function setUp(): Promise<{
  doli: OlmMachine;
  alice: Alice;
  published: PublishedKeys;
}> {
  const doli = await OlmMachine.initialize(
    new UserId(BOT.userId),
    new DeviceId(BOT.deviceId),
  );
  const published = await publishKeys(doli);
  const alice = await aliceInRoom(ROOM, BOT, published);
  return { doli, alice, published };
}

export function encryptedTarget(
  target: RoomTarget,
): Extract<RoomTarget, { kind: "encrypted" }> {
  if (target.kind !== "encrypted") throw new Error("salon en clair");
  return target;
}

// L'événement que le serveur rend après l'envoi chiffré de `REPLY`.
export async function sent(
  target: RoomTarget,
  eventId: string,
): Promise<MatrixEvent & { content: Record<string, unknown> }> {
  return {
    type: "m.room.encrypted",
    event_id: eventId,
    sender: BOT.userId,
    origin_server_ts: 1_765_360_000_000,
    room_id: ROOM,
    content: await encryptedTarget(target).encrypt("m.room.message", REPLY),
  };
}

export const ENCRYPTED_ROOM = { "m.room.encryption": { algorithm: MEGOLM } };

export const ENCRYPTED_CONFIG: RoomEncryptionConfig = {
  algorithm: MEGOLM,
  rotationPeriodMs: undefined,
  rotationPeriodMessages: undefined,
};
