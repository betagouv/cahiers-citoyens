import {
  DeviceId,
  EncryptionSettings,
  KeysClaimRequest,
  KeysQueryRequest,
  OlmMachine,
  RoomId,
  type ToDeviceRequest,
  UserId,
} from "@matrix-org/matrix-sdk-crypto-wasm";
import type { MatrixEvent, TchapIdentity } from "../lib/tchap-account";

// Alice, membre d'un salon chiffré, avec le vrai `OlmMachine` d'Element.
// Elle envoie à l'appareil de l'assistant la clé du salon, puis des messages
// chiffrés.

export const ALICE = "@alice:matrix.test";

// Ce que l'appareil de l'assistant publie par `/keys/upload`.
export interface PublishedKeys {
  device_keys: unknown;
  one_time_keys: unknown;
}

export interface Alice {
  // Les messages `to_device` qui portent la clé du salon à l'assistant.
  roomKeyEvents: MatrixEvent[];
  encrypt(
    eventId: string,
    content: Record<string, unknown>,
  ): Promise<MatrixEvent>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function isPublishedKeys(value: unknown): value is PublishedKeys {
  return isRecord(value) && "device_keys" in value && "one_time_keys" in value;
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

// Les messages tels que l'appareil de l'assistant les reçoit par `/sync`.
function toDeviceEvents(requests: ToDeviceRequest[]): MatrixEvent[] {
  return requests.flatMap((request) =>
    [request.body]
      .map((body): unknown => JSON.parse(body))
      .filter(isToDeviceBody)
      .flatMap(({ messages }) => Object.values(messages))
      .flatMap((devices) => Object.values(devices))
      .map((content) => ({ type: request.event_type, sender: ALICE, content })),
  );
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

// Alice ouvre une session Olm avec l'appareil `bot` et lui envoie la clé du
// salon `roomId`.
export async function aliceInRoom(
  roomId: string,
  bot: TchapIdentity,
  published: PublishedKeys,
): Promise<Alice> {
  const alice = await OlmMachine.initialize(
    new UserId(ALICE),
    new DeviceId("ALICEDEVICE"),
  );
  await openOlmSession(alice, bot, published);
  const shares = await alice.shareRoomKey(
    new RoomId(roomId),
    [new UserId(bot.userId)],
    new EncryptionSettings(),
  );
  return {
    roomKeyEvents: toDeviceEvents(shares),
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
  };
}
