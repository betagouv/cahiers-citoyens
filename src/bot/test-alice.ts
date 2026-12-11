import {
  DecryptionSettings,
  DeviceId,
  DeviceLists,
  EncryptionSettings,
  KeysClaimRequest,
  KeysQueryRequest,
  KeysUploadRequest,
  OlmMachine,
  RoomId,
  TrustRequirement,
  UserId,
} from "@matrix-org/matrix-sdk-crypto-wasm";
import type { MatrixEvent, TchapIdentity } from "../lib/tchap-account";

// Alice, membre d'un salon chiffré, avec le vrai `OlmMachine` d'Element.
// Elle envoie à l'appareil de l'assistant la clé du salon, puis des messages
// chiffrés, et lit ce que l'assistant y chiffre.

export const ALICE = "@alice:matrix.test";
export const ALICE_DEVICE = "ALICEDEVICE";

// Ce qu'un appareil publie par `/keys/upload`.
export interface PublishedKeys {
  device_keys: unknown;
  one_time_keys: Record<string, unknown>;
}

// Les appareils que le serveur connaît, par compte puis par appareil.
export type KeyDirectory = Record<string, Record<string, PublishedKeys>>;

function eachDevice<T>(
  directory: KeyDirectory,
  users: string[],
  pick: (keys: PublishedKeys) => T,
): Record<string, Record<string, T>> {
  return Object.fromEntries(
    users.map((userId) => [
      userId,
      Object.fromEntries(
        Object.entries(directory[userId] ?? {}).map(([deviceId, keys]) => [
          deviceId,
          pick(keys),
        ]),
      ),
    ]),
  );
}

// Les comptes que vise une requête de clés, sous `field` de son corps.
function requestedUsers(body: string, field: string): string[] {
  const parsed: unknown = JSON.parse(body);
  return [parsed]
    .filter(isRecord)
    .map((request) => request[field])
    .filter(isRecord)
    .flatMap((users) => Object.keys(users));
}

// Ce que répond le serveur à une recherche de clés (`/keys/query`, `body`
// tel qu'envoyé) : les appareils de `directory` pour chaque compte demandé,
// aucun pour un compte inconnu.
export function queryAnswer(body: string, directory: KeyDirectory): unknown {
  const users = requestedUsers(body, "device_keys");
  return {
    device_keys: eachDevice(directory, users, (keys) => keys.device_keys),
    failures: {},
  };
}

// Ce que répond le serveur à une réclamation de clés à usage unique
// (`/keys/claim`) : la première clé de chaque appareil des comptes demandés.
export function claimAnswer(body: string, directory: KeyDirectory): unknown {
  const users = requestedUsers(body, "one_time_keys");
  return {
    one_time_keys: eachDevice(directory, users, (keys) =>
      Object.fromEntries(Object.entries(keys.one_time_keys).slice(0, 1)),
    ),
    failures: {},
  };
}

export interface Alice {
  // Ce que l'appareil d'Alice a publié, que le serveur rend à l'assistant.
  published: PublishedKeys;
  // Les messages `to_device` qui portent la clé du salon à l'assistant.
  roomKeyEvents: MatrixEvent[];
  encrypt(
    eventId: string,
    content: Record<string, unknown>,
  ): Promise<MatrixEvent>;
  // Reçoit les messages `to_device` que l'assistant lui adresse
  // (`/sendToDevice`, corps tels qu'envoyés), puis déchiffre un événement
  // `m.room.encrypted` qu'il a posté dans le salon.
  read(
    toDeviceBodies: { eventType: string; body: unknown }[],
    event: MatrixEvent,
  ): Promise<unknown>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function isPublishedKeys(value: unknown): value is PublishedKeys {
  return (
    isRecord(value) && "device_keys" in value && isRecord(value.one_time_keys)
  );
}

interface ToDeviceBody {
  messages: Record<string, Record<string, unknown>>;
}

function isToDeviceBody(value: unknown): value is ToDeviceBody {
  return (
    isRecord(value) &&
    isRecord(value.messages) &&
    Object.values(value.messages).every(isRecord)
  );
}

// Les messages adressés à `recipient` (à tous sans lui) dans le corps d'un
// `/sendToDevice`, tels que son appareil les reçoit par `/sync`.
export function toDeviceEvents(
  { eventType, body }: { eventType: string; body: unknown },
  sender: string,
  recipient: string | undefined,
): MatrixEvent[] {
  return [body]
    .filter(isToDeviceBody)
    .flatMap(({ messages }) => Object.entries(messages))
    .filter(([userId]) => recipient === undefined || userId === recipient)
    .flatMap(([, devices]) => Object.values(devices))
    .map((content) => ({ type: eventType, sender, content }));
}

// L'appareil publie ses clés ; le serveur garde les 50 à usage unique.
export async function publishKeys(machine: OlmMachine): Promise<PublishedKeys> {
  const uploads = (await machine.outgoingRequests()).filter(
    (request) => request instanceof KeysUploadRequest,
  );
  for (const upload of uploads) {
    await machine.markRequestAsSent(
      upload.id,
      upload.type,
      JSON.stringify({ one_time_key_counts: { signed_curve25519: 50 } }),
    );
  }
  const [published] = uploads
    .map((upload): unknown => JSON.parse(upload.body))
    .filter(isPublishedKeys);
  return published;
}

// Le serveur rend à Alice l'appareil de l'assistant, puis une de ses clés à
// usage unique : la première de celles qu'il a publiées.
async function openOlmSession(
  alice: OlmMachine,
  { userId, deviceId }: TchapIdentity,
  published: PublishedKeys,
): Promise<void> {
  await alice.updateTrackedUsers([new UserId(userId)]);
  const queries = (await alice.outgoingRequests()).filter(
    (request) => request instanceof KeysQueryRequest,
  );
  for (const query of queries) {
    await alice.markRequestAsSent(
      query.id,
      query.type,
      JSON.stringify({
        device_keys: { [userId]: { [deviceId]: published.device_keys } },
      }),
    );
  }
  const claims = [await alice.getMissingSessions([new UserId(userId)])].filter(
    (request) => request instanceof KeysClaimRequest,
  );
  for (const claim of claims) {
    await alice.markRequestAsSent(
      claim.id,
      claim.type,
      JSON.stringify({
        one_time_keys: { [userId]: { [deviceId]: published.one_time_keys } },
        failures: {},
      }),
    );
  }
}

const DECRYPTION = new DecryptionSettings(TrustRequirement.Untrusted);

// Alice ouvre une session Olm avec l'appareil `bot` et lui envoie la clé du
// salon `roomId`.
export async function aliceInRoom(
  roomId: string,
  bot: TchapIdentity,
  published: PublishedKeys,
): Promise<Alice> {
  const alice = await OlmMachine.initialize(
    new UserId(ALICE),
    new DeviceId(ALICE_DEVICE),
  );
  const own = await publishKeys(alice);
  await openOlmSession(alice, bot, published);
  const shares = await alice.shareRoomKey(
    new RoomId(roomId),
    [new UserId(bot.userId)],
    new EncryptionSettings(),
  );
  return {
    published: own,
    roomKeyEvents: shares.flatMap((share) =>
      toDeviceEvents(
        { eventType: share.event_type, body: JSON.parse(share.body) },
        ALICE,
        undefined,
      ),
    ),
    async encrypt(eventId, content) {
      const encrypted: unknown = JSON.parse(
        await alice.encryptRoomEvent(
          new RoomId(roomId),
          "m.room.message",
          JSON.stringify(content),
        ),
      );
      return {
        type: "m.room.encrypted",
        event_id: eventId,
        sender: ALICE,
        origin_server_ts: 1_765_360_000_000,
        room_id: roomId,
        content: encrypted,
      };
    },
    read: (toDeviceBodies, event) =>
      readFrom(alice, bot, roomId, toDeviceBodies, event),
  };
}

async function readFrom(
  alice: OlmMachine,
  bot: TchapIdentity,
  roomId: string,
  toDeviceBodies: Parameters<Alice["read"]>[0],
  event: MatrixEvent,
): Promise<unknown> {
  await alice.receiveSyncChanges(
    JSON.stringify(
      toDeviceBodies.flatMap((sent) => toDeviceEvents(sent, bot.userId, ALICE)),
    ),
    new DeviceLists(),
    new Map(),
    undefined,
  );
  const decrypted = await alice.decryptRoomEvent(
    JSON.stringify(event),
    new RoomId(roomId),
    DECRYPTION,
  );
  const plain: unknown = JSON.parse(decrypted.event);
  return plain;
}
