// Requêtes de l'appareil de chiffrement de l'assistant Tchap : publication et
// recherche de clés, messages entre appareils. Le corps vient tel quel de
// l'appareil, la réponse lui revient telle quelle. Le jeton ne doit jamais
// apparaître dans un log ni une erreur.

import {
  type RequestOptions,
  type TchapAccount,
  homeserverBase,
} from "./tchap";

const KEYS_PATHS = {
  "keys-upload": "/_matrix/client/v3/keys/upload",
  "keys-query": "/_matrix/client/v3/keys/query",
  "keys-claim": "/_matrix/client/v3/keys/claim",
  "signature-upload": "/_matrix/client/v3/keys/signatures/upload",
} as const;

export type KeysRequest =
  | { kind: keyof typeof KEYS_PATHS; body: string }
  | { kind: "to-device"; eventType: string; txnId: string; body: string };

function endpoint(request: KeysRequest): { method: string; path: string } {
  if (request.kind !== "to-device") {
    return { method: "POST", path: KEYS_PATHS[request.kind] };
  }
  const type = encodeURIComponent(request.eventType);
  const txnId = encodeURIComponent(request.txnId);
  return {
    method: "PUT",
    path: `/_matrix/client/v3/sendToDevice/${type}/${txnId}`,
  };
}

// Renvoie le corps JSON de la réponse, en texte.
export async function sendKeysRequest(
  account: TchapAccount,
  request: KeysRequest,
  { fetch, timeoutMs = 10_000 }: RequestOptions,
): Promise<string> {
  const { method, path } = endpoint(request);
  const response = await fetch(`${homeserverBase(account)}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${account.accessToken}`,
      "content-type": "application/json",
    },
    body: request.body,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`Tchap en ${response.status}`);
  return response.text();
}
