// OlmMachine garde ses clés dans IndexedDB, que Node n'a pas :
// fake-indexeddb le fournit en mémoire, et l'instantané le sauve en base.
import "fake-indexeddb/auto";
import {
  DecryptionErrorCode,
  DecryptionSettings,
  DeviceId,
  DeviceLists,
  MegolmDecryptionError,
  OlmMachine,
  RoomId,
  StoreHandle,
  TrustRequirement,
  UserId,
} from "@matrix-org/matrix-sdk-crypto-wasm";
import type { DeviceSnapshot } from "../lib/bot-api/crypto-state-store";
import type {
  EventDecryptor,
  MatrixEvent,
  TchapIdentity,
} from "../lib/tchap-account";
import { type DeviceDeps, sendOutgoingRequests } from "./device-requests";
import { dumpIndexedDb, restoreIndexedDb } from "./indexed-db-snapshot";
import type { SyncCryptoChanges } from "./matrix-sync";
import { errorMessage } from "./respond";
import {
  type RoomDeps,
  type RoomTarget,
  createRoomCrypto,
} from "./room-crypto";

// L'appareil Matrix de l'assistant, qui détient ses clés de chiffrement.
// Il rend en clair un événement chiffré quand il a reçu sa clé de salon ;
// sinon il le journalise (`bot.decrypt-failed`) et rend `undefined`.
export interface BotDevice extends EventDecryptor {
  // Clé publique d'identité (curve25519) : la même d'un démarrage à l'autre
  // tant que l'appareil retrouve son stockage.
  identityKey: string;
  // Passe à l'appareil les changements d'un lot de `/sync`, puis envoie les
  // requêtes qu'il demande. Une requête refusée est journalisée et reste en
  // file : l'appareil la redemande au lot suivant.
  receiveSync(changes: SyncCryptoChanges): Promise<void>;
  // Où part un événement dans ce salon : en clair, ou chiffré par
  // l'appareil. Lève quand le salon est chiffré par un algorithme inconnu.
  resolveRoom(roomId: string): Promise<RoomTarget>;
  snapshot(): Promise<DeviceSnapshot>;
}

const STORE_NAME = "tchap-bot";

// Doli ne vérifie pas les appareils des membres : l'expéditeur reste celui
// qu'affirme le serveur, comme dans un salon en clair.
const DECRYPTION = new DecryptionSettings(TrustRequirement.Untrusted);

function decryptionFailure(error: unknown): string {
  return error instanceof MegolmDecryptionError
    ? DecryptionErrorCode[error.code]
    : errorMessage(error);
}

// L'événement entier, son type et son contenu en clair.
async function decryptRoomEvent(
  machine: OlmMachine,
  roomId: string,
  event: MatrixEvent,
  log: DeviceDeps["log"],
): Promise<unknown> {
  if (event.type !== "m.room.encrypted") return event;
  try {
    const decrypted = await machine.decryptRoomEvent(
      JSON.stringify(event),
      new RoomId(roomId),
      DECRYPTION,
    );
    return JSON.parse(decrypted.event);
  } catch (error) {
    log({
      event: "bot.decrypt-failed",
      room: roomId,
      eventId: String(event.event_id),
      reason: decryptionFailure(error),
    });
    return undefined;
  }
}

function userIds(ids: string[]): UserId[] {
  return ids.map((id) => new UserId(id));
}

// `store` : l'instantané du même appareil, absent pour un appareil neuf. Il
// doit être chiffré par la même `passphrase`.
export async function openBotDevice(
  identity: TchapIdentity,
  passphrase: string,
  store: string | undefined,
  deps: RoomDeps,
): Promise<BotDevice> {
  if (store !== undefined) {
    await restoreIndexedDb(Buffer.from(store, "base64"));
  }
  const machine = await OlmMachine.initFromStore(
    new UserId(identity.userId),
    new DeviceId(identity.deviceId),
    await StoreHandle.open(STORE_NAME, passphrase),
  );
  const rooms = createRoomCrypto(machine, deps);
  return {
    identityKey: machine.identityKeys.curve25519.toBase64(),
    async receiveSync(changes) {
      await rooms.learn(changes.roomStates);
      await machine.receiveSyncChanges(
        JSON.stringify(changes.toDeviceEvents),
        new DeviceLists(
          userIds(changes.changedUserIds),
          userIds(changes.leftUserIds),
        ),
        new Map(Object.entries(changes.oneTimeKeyCounts)),
        changes.unusedFallbackKeyTypes === undefined
          ? undefined
          : new Set(changes.unusedFallbackKeyTypes),
      );
      await sendOutgoingRequests(machine, deps);
    },
    decryptEvent: (roomId, event) =>
      decryptRoomEvent(machine, roomId, event, deps.log),
    resolveRoom: (roomId) => rooms.resolve(roomId),
    async snapshot() {
      const bytes = await dumpIndexedDb();
      return {
        deviceId: identity.deviceId,
        store: Buffer.from(bytes).toString("base64"),
      };
    },
  };
}
