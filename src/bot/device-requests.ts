import {
  KeysClaimRequest,
  KeysQueryRequest,
  KeysUploadRequest,
  type OlmMachine,
  SignatureUploadRequest,
  ToDeviceRequest,
} from "@matrix-org/matrix-sdk-crypto-wasm";
import type { KeysRequest } from "../lib/tchap-keys";
import type { BotEvent } from "./bot-deps";
import { errorMessage } from "./respond";

export interface DeviceDeps {
  sendKeysRequest(request: KeysRequest): Promise<string>;
  log(line: BotEvent): void;
}

// Ce que l'envoi des requêtes demande à OlmMachine.
export type RequestQueue = Pick<
  OlmMachine,
  "outgoingRequests" | "markRequestAsSent"
>;

export type OutgoingRequest = Awaited<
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

// Envoie une requête et rend sa réponse à l'appareil ; lève si le serveur la
// refuse, et l'appareil la redemandera.
export async function sendRequest(
  machine: RequestQueue,
  request: KeysClaimRequest | ToDeviceRequest,
  deps: DeviceDeps,
): Promise<void> {
  const { body } = request;
  const response = await deps.sendKeysRequest(
    request instanceof KeysClaimRequest
      ? { kind: "keys-claim", body }
      : {
          kind: "to-device",
          eventType: request.event_type,
          txnId: request.txn_id,
          body,
        },
  );
  await machine.markRequestAsSent(request.id, request.type, response);
}

// Envoie la file de l'appareil. Une requête refusée est journalisée et reste
// en file : l'appareil la redemande plus tard.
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
