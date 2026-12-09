// Appels faits au nom du compte de service par l'assistant Tchap. Le jeton ne
// doit jamais apparaître dans un log ni une erreur.

import {
  type RequestOptions,
  type SendOptions,
  type TchapAccount,
  homeserverBase,
} from "./tchap";

function parseUserId(json: unknown): string {
  if (
    typeof json === "object" &&
    json !== null &&
    "user_id" in json &&
    typeof json.user_id === "string"
  ) {
    return json.user_id;
  }
  throw new Error("Tchap : réponse whoami invalide");
}

// Identifiant Matrix (`@…:…`) du compte qui détient le jeton.
export async function whoAmI(
  account: TchapAccount,
  { fetch, timeoutMs = 10_000 }: RequestOptions,
): Promise<string> {
  const response = await fetch(
    `${homeserverBase(account)}/_matrix/client/v3/account/whoami`,
    {
      method: "GET",
      headers: { authorization: `Bearer ${account.accessToken}` },
      signal: AbortSignal.timeout(timeoutMs),
    },
  );
  if (!response.ok) throw new Error(`Tchap en ${response.status}`);
  return parseUserId(await response.json());
}

// Accepte une invitation. Rejoindre un salon déjà rejoint ne change rien.
export async function joinRoom(
  account: TchapAccount,
  roomId: string,
  { fetch, timeoutMs = 10_000 }: RequestOptions,
): Promise<void> {
  const room = encodeURIComponent(roomId);
  const response = await fetch(
    `${homeserverBase(account)}/_matrix/client/v3/rooms/${room}/join`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${account.accessToken}`,
        "content-type": "application/json",
      },
      body: "{}",
      signal: AbortSignal.timeout(timeoutMs),
    },
  );
  if (!response.ok) throw new Error(`Tchap en ${response.status}`);
}

// Réaction (emoji) posée sur un message.
export async function reactTo(
  account: TchapAccount,
  roomId: string,
  eventId: string,
  key: string,
  { fetch, txnId, timeoutMs = 10_000 }: SendOptions,
): Promise<void> {
  const room = encodeURIComponent(roomId);
  const url = `${homeserverBase(account)}/_matrix/client/v3/rooms/${room}/send/m.reaction/${encodeURIComponent(txnId)}`;
  const response = await fetch(url, {
    method: "PUT",
    headers: {
      authorization: `Bearer ${account.accessToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      "m.relates_to": { rel_type: "m.annotation", event_id: eventId, key },
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`Tchap en ${response.status}`);
}

// Indicateur « en train d'écrire ». Matrix l'efface de lui-même après `timeout`
// si l'arrêt n'arrive jamais.
export async function setTyping(
  account: TchapAccount,
  roomId: string,
  userId: string,
  typing: boolean,
  { fetch, timeoutMs = 10_000 }: RequestOptions,
): Promise<void> {
  const room = encodeURIComponent(roomId);
  const user = encodeURIComponent(userId);
  const response = await fetch(
    `${homeserverBase(account)}/_matrix/client/v3/rooms/${room}/typing/${user}`,
    {
      method: "PUT",
      headers: {
        authorization: `Bearer ${account.accessToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(typing ? { typing, timeout: 30_000 } : { typing }),
      signal: AbortSignal.timeout(timeoutMs),
    },
  );
  if (!response.ok) throw new Error(`Tchap en ${response.status}`);
}
