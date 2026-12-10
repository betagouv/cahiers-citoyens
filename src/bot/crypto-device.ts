// OlmMachine garde ses clés dans IndexedDB, que Node n'a pas :
// fake-indexeddb le fournit en mémoire, et l'instantané le sauve en base.
import "fake-indexeddb/auto";
import {
  DeviceId,
  DeviceLists,
  KeysClaimRequest,
  KeysQueryRequest,
  KeysUploadRequest,
  OlmMachine,
  SignatureUploadRequest,
  StoreHandle,
  ToDeviceRequest,
  UserId,
} from "@matrix-org/matrix-sdk-crypto-wasm";
import type { DeviceSnapshot } from "../lib/bot-api/crypto-state-store";
import type { TchapIdentity } from "../lib/tchap-account";
import type { KeysRequest } from "../lib/tchap-keys";
import type { BotEvent } from "./bot-deps";
import { dumpIndexedDb, restoreIndexedDb } from "./indexed-db-snapshot";
import type { SyncCryptoChanges } from "./matrix-sync";
import { errorMessage } from "./respond";

// L'appareil Matrix de l'assistant, qui détient ses clés de chiffrement.
export interface BotDevice {
  // Clé publique d'identité (curve25519) : la même d'un démarrage à l'autre
  // tant que l'appareil retrouve son stockage.
  identityKey: string;
  // Passe à l'appareil les changements d'un lot de `/sync`, puis envoie les
  // requêtes qu'il demande. Une requête refusée est journalisée et reste en
  // file : l'appareil la redemande au lot suivant.
  receiveSync(changes: SyncCryptoChanges): Promise<void>;
  snapshot(): Promise<DeviceSnapshot>;
}

export interface DeviceDeps {
  sendKeysRequest(request: KeysRequest): Promise<string>;
  log(line: BotEvent): void;
}

const STORE_NAME = "tchap-bot";

// Ce que l'envoi des requêtes demande à OlmMachine.
export type RequestQueue = Pick<
  OlmMachine,
  "outgoingRequests" | "markRequestAsSent"
>;

type OutgoingRequest = Awaited<
  ReturnType<RequestQueue["outgoingRequests"]>
>[number];

// `undefined` : une requête que l'assistant n'envoie pas encore (message
// chiffré dans un salon pour la vérification, sauvegarde des clés).
function keysRequest(request: OutgoingRequest): KeysRequest | undefined {
  const { body } = request;
  if (request instanceof KeysUploadRequest) {
    return { kind: "keys-upload", body };
  }
  if (request instanceof KeysQueryRequest) {
    return { kind: "keys-query", body };
  }
  if (request instanceof KeysClaimRequest) {
    return { kind: "keys-claim", body };
  }
  if (request instanceof SignatureUploadRequest) {
    return { kind: "signature-upload", body };
  }
  if (request instanceof ToDeviceRequest) {
    const { event_type: eventType, txn_id: txnId } = request;
    return { kind: "to-device", eventType, txnId, body };
  }
  return undefined;
}

export async function sendOutgoingRequests(
  machine: RequestQueue,
  deps: DeviceDeps,
): Promise<void> {
  for (const request of await machine.outgoingRequests()) {
    const outgoing = keysRequest(request);
    // Une signature sans identifiant ne peut pas être marquée envoyée.
    if (outgoing === undefined || request.id === undefined) {
      deps.log({
        event: "bot.crypto-request-skipped",
        request: request.constructor.name,
      });
      continue;
    }
    try {
      const response = await deps.sendKeysRequest(outgoing);
      await machine.markRequestAsSent(request.id, request.type, response);
    } catch (error) {
      deps.log({
        event: "bot.crypto-request-failed",
        request: outgoing.kind,
        error: errorMessage(error),
      });
    }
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
  deps: DeviceDeps,
): Promise<BotDevice> {
  if (store !== undefined) {
    await restoreIndexedDb(Buffer.from(store, "base64"));
  }
  const machine = await OlmMachine.initFromStore(
    new UserId(identity.userId),
    new DeviceId(identity.deviceId),
    await StoreHandle.open(STORE_NAME, passphrase),
  );
  return {
    identityKey: machine.identityKeys.curve25519.toBase64(),
    async receiveSync(changes) {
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
    async snapshot() {
      const bytes = await dumpIndexedDb();
      return {
        deviceId: identity.deviceId,
        store: Buffer.from(bytes).toString("base64"),
      };
    },
  };
}
