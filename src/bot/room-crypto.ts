import {
  CollectStrategy,
  EncryptionAlgorithm,
  EncryptionSettings,
  HistoryVisibility,
  type OlmMachine,
  RoomId,
  RoomSettings,
  UserId,
} from "@matrix-org/matrix-sdk-crypto-wasm";
import type { RoomMember } from "../lib/tchap-room";
import {
  type DeviceDeps,
  type RequestQueue,
  sendOutgoingRequests,
  sendRequest,
} from "./device-requests";
import { errorMessage } from "./respond";
import {
  type HistoryVisibilityName,
  MEGOLM,
  type RoomEncryptionConfig,
  type RoomStateChange,
  parseEncryption,
  parseHistoryVisibility,
} from "./room-state";

// Le salon où part un événement, résolu une fois par envoi. Seul un salon
// sans `m.room.encryption` se résout en `plaintext`, et seul `encrypted` sait
// produire le contenu d'un `m.room.encrypted`.
export type RoomTarget =
  | { kind: "plaintext" }
  | {
      kind: "encrypted";
      encrypt(
        eventType: string,
        content: object,
      ): Promise<Record<string, unknown>>;
    };

export interface RoomDeps extends DeviceDeps {
  // `undefined` quand le salon n'a pas cet état.
  fetchStateContent(
    roomId: string,
    eventType: string,
  ): Promise<Record<string, unknown> | undefined>;
  fetchMembers(roomId: string): Promise<RoomMember[]>;
}

export interface RoomCrypto {
  learn(changes: Record<string, RoomStateChange>): Promise<void>;
  resolve(roomId: string): Promise<RoomTarget>;
}

export type RoomMachine = RequestQueue &
  Pick<
    OlmMachine,
    | "getRoomSettings"
    | "setRoomSettings"
    | "updateTrackedUsers"
    | "getMissingSessions"
    | "invalidateGroupSession"
    | "shareRoomKey"
    | "encryptRoomEvent"
  >;

const PLAINTEXT: RoomTarget = { kind: "plaintext" };

const VISIBILITY: Record<HistoryVisibilityName, HistoryVisibility> = {
  invited: HistoryVisibility.Invited,
  joined: HistoryVisibility.Joined,
  shared: HistoryVisibility.Shared,
  world_readable: HistoryVisibility.WorldReadable,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseEncrypted(json: string): Record<string, unknown> {
  const content: unknown = JSON.parse(json);
  if (!isRecord(content)) throw new Error("Chiffrement : contenu invalide");
  return content;
}

// Comme Element : les invités reçoivent la clé, sauf quand l'historique ne
// s'ouvre qu'aux membres présents.
export function recipients(
  members: RoomMember[],
  visibility: HistoryVisibilityName,
): string[] {
  return members
    .filter(
      ({ membership }) => membership === "join" || visibility !== "joined",
    )
    .map(({ userId }) => userId);
}

// Doli partage la clé avec tous les appareils des membres, vérifiés ou non :
// il ne vérifie aucun appareil (`TrustRequirement.Untrusted` à la lecture).
export function encryptionSettings(
  room: RoomSettings,
  visibility: HistoryVisibilityName,
): EncryptionSettings {
  const settings = new EncryptionSettings();
  settings.sharingStrategy = CollectStrategy.allDevices();
  settings.historyVisibility = VISIBILITY[visibility];
  const { sessionRotationPeriodMs: ms } = room;
  const { sessionRotationPeriodMessages: messages } = room;
  // La période de rotation se compte en microsecondes.
  if (ms !== undefined) settings.rotationPeriod = BigInt(Math.round(ms * 1000));
  if (messages !== undefined) {
    settings.rotationPeriodMessages = BigInt(Math.round(messages));
  }
  return settings;
}

function userIds(ids: string[]): UserId[] {
  return ids.map((id) => new UserId(id));
}

// Un salon sans réglages de chiffrement, tel que ce processus l'a appris : en
// clair (le serveur n'a pas de `m.room.encryption`), ou chiffré par un
// algorithme inconnu. Un salon en clair passe chiffré au premier
// `m.room.encryption` ; rien ne le ramène en clair, puisqu'il ne se relit
// sur le serveur que tant qu'il est inconnu.
type RoomWithoutSettings = "plaintext" | "unsupported";

// Ce que l'appareil sait des salons. Les réglages d'un salon chiffré par
// Megolm vivent dans le stockage d'OlmMachine, donc dans l'instantané, qui
// refuse ceux qui affaibliraient le chiffrement.
interface Rooms {
  machine: RoomMachine;
  deps: RoomDeps;
  known: Map<string, RoomWithoutSettings>;
  visibility: Map<string, HistoryVisibilityName>;
  // Salons où ce processus a déjà chiffré : la première fois, il écarte la
  // session sortante relue de l'instantané, qu'un worker précédent a pu
  // faire avancer sans la sauver.
  rotated: Set<string>;
}

async function enableEncryption(
  { machine, deps, known }: Rooms,
  roomId: string,
  config: RoomEncryptionConfig,
): Promise<void> {
  // Un algorithme inconnu laisse le salon sans réglages : rien n'y part.
  if (config.algorithm !== MEGOLM) {
    known.set(roomId, "unsupported");
    return;
  }
  known.delete(roomId);
  const settings = new RoomSettings();
  settings.algorithm = EncryptionAlgorithm.MegolmV1AesSha2;
  settings.sessionRotationPeriodMs = config.rotationPeriodMs;
  settings.sessionRotationPeriodMessages = config.rotationPeriodMessages;
  try {
    await machine.setRoomSettings(new RoomId(roomId), settings);
  } catch (error) {
    deps.log({
      event: "bot.encryption-change-ignored",
      room: roomId,
      reason: errorMessage(error),
    });
  }
}

async function historyVisibility(
  { deps, visibility }: Rooms,
  roomId: string,
): Promise<HistoryVisibilityName> {
  const known = visibility.get(roomId);
  if (known !== undefined) return known;
  const content = await deps.fetchStateContent(
    roomId,
    "m.room.history_visibility",
  );
  // Sans état, la spécification vaut `shared`.
  const fetched = parseHistoryVisibility(content) ?? "shared";
  visibility.set(roomId, fetched);
  return fetched;
}

// Membres lus à chaque envoi : un départ fait tourner la session, une
// arrivée reçoit la clé courante.
async function encryptFor(
  rooms: Rooms,
  roomId: string,
  room: RoomSettings,
  { eventType, content }: { eventType: string; content: object },
): Promise<Record<string, unknown>> {
  const { machine, deps, rotated } = rooms;
  const shown = await historyVisibility(rooms, roomId);
  const users = recipients(await deps.fetchMembers(roomId), shown);
  await machine.updateTrackedUsers(userIds(users));
  await sendOutgoingRequests(machine, deps);
  const claim = await machine.getMissingSessions(userIds(users));
  if (claim) await sendRequest(machine, claim, deps);
  if (!rotated.has(roomId)) {
    await machine.invalidateGroupSession(new RoomId(roomId));
    rotated.add(roomId);
  }
  const shares = await machine.shareRoomKey(
    new RoomId(roomId),
    userIds(users),
    encryptionSettings(room, shown),
  );
  for (const share of shares) await sendRequest(machine, share, deps);
  return parseEncrypted(
    await machine.encryptRoomEvent(
      new RoomId(roomId),
      eventType,
      JSON.stringify(content),
    ),
  );
}

async function settingsOf(
  { machine }: Rooms,
  roomId: string,
): Promise<RoomSettings | undefined> {
  return machine.getRoomSettings(new RoomId(roomId));
}

// Un salon que ni `/sync` ni l'instantané n'ont fait connaître se lit sur le
// serveur, une fois par processus.
async function resolve(rooms: Rooms, roomId: string): Promise<RoomTarget> {
  const { deps, known } = rooms;
  if (!known.has(roomId) && (await settingsOf(rooms, roomId)) === undefined) {
    const content = await deps.fetchStateContent(roomId, "m.room.encryption");
    if (content === undefined) known.set(roomId, "plaintext");
    else await enableEncryption(rooms, roomId, parseEncryption(content));
  }
  if (known.get(roomId) === "plaintext") return PLAINTEXT;
  const room = await settingsOf(rooms, roomId);
  if (room === undefined) {
    throw new Error("Tchap : chiffrement du salon non pris en charge");
  }
  return {
    kind: "encrypted",
    encrypt: (eventType, content) =>
      encryptFor(rooms, roomId, room, { eventType, content }),
  };
}

export function createRoomCrypto(
  machine: RoomMachine,
  deps: RoomDeps,
): RoomCrypto {
  const rooms: Rooms = {
    machine,
    deps,
    known: new Map(),
    visibility: new Map(),
    rotated: new Set(),
  };
  return {
    async learn(changes) {
      for (const [roomId, change] of Object.entries(changes)) {
        if (change.historyVisibility !== undefined) {
          rooms.visibility.set(roomId, change.historyVisibility);
        }
        if (change.encryption !== undefined) {
          await enableEncryption(rooms, roomId, change.encryption);
        }
      }
    },
    resolve: (roomId) => resolve(rooms, roomId),
  };
}
