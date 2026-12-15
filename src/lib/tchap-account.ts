// Appels faits au nom du compte de service par l'assistant Tchap. Le jeton ne
// doit jamais apparaître dans un log ni une erreur.

import {
  type RequestOptions,
  type SendOptions,
  type TchapAccount,
  homeserverBase,
  putRoomEvent,
} from "./tchap";

// Le compte et l'appareil Matrix qui détiennent le jeton.
export interface TchapIdentity {
  userId: string;
  deviceId: string;
}

function parseIdentity(json: unknown): TchapIdentity {
  if (
    typeof json === "object" &&
    json !== null &&
    "user_id" in json &&
    typeof json.user_id === "string" &&
    "device_id" in json &&
    typeof json.device_id === "string"
  ) {
    return { userId: json.user_id, deviceId: json.device_id };
  }
  throw new Error("Tchap : réponse whoami invalide");
}

// Un jeton de connexion porte toujours un appareil ; un jeton d'application
// de service n'en a pas et ne peut pas chiffrer.
export async function whoAmI(
  account: TchapAccount,
  { fetch, timeoutMs = 10_000 }: RequestOptions,
): Promise<TchapIdentity> {
  const response = await fetch(
    `${homeserverBase(account)}/_matrix/client/v3/account/whoami`,
    {
      method: "GET",
      headers: { authorization: `Bearer ${account.accessToken}` },
      signal: AbortSignal.timeout(timeoutMs),
    },
  );
  if (!response.ok) throw new Error(`Tchap en ${response.status}`);
  return parseIdentity(await response.json());
}

// `gone` : le serveur refuse (403) ou ne connaît pas le salon (404), le plus
// souvent parce que l'invitation a été retirée.
export type MembershipResult = "done" | "gone";

async function changeMembership(
  account: TchapAccount,
  roomId: string,
  action: "join" | "leave",
  { fetch, timeoutMs = 10_000 }: RequestOptions,
): Promise<MembershipResult> {
  const room = encodeURIComponent(roomId);
  const response = await fetch(
    `${homeserverBase(account)}/_matrix/client/v3/rooms/${room}/${action}`,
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
  if (response.status === 403 || response.status === 404) return "gone";
  if (!response.ok) throw new Error(`Tchap en ${response.status}`);
  return "done";
}

// Accepte une invitation. Rejoindre un salon déjà rejoint ne change rien.
export function joinRoom(
  account: TchapAccount,
  roomId: string,
  options: RequestOptions,
): Promise<MembershipResult> {
  return changeMembership(account, roomId, "join", options);
}

// Refuse une invitation, ou quitte un salon.
export function leaveRoom(
  account: TchapAccount,
  roomId: string,
  options: RequestOptions,
): Promise<MembershipResult> {
  return changeMembership(account, roomId, "leave", options);
}

// Réaction (emoji) du site posée sur un message, en clair.
export async function reactTo(
  account: TchapAccount,
  roomId: string,
  eventId: string,
  key: string,
  options: SendOptions,
): Promise<void> {
  await putRoomEvent(
    account,
    roomId,
    "m.reaction",
    { "m.relates_to": { rel_type: "m.annotation", event_id: eventId, key } },
    options,
  );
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

// Un événement relu par l'assistant : son contenu reste à interpréter selon
// ce qu'il en attend.
export interface FetchedEvent {
  eventId: string;
  sender: string;
  content: Record<string, unknown>;
}

// Un événement de salon tel que le serveur l'envoie.
export type MatrixEvent = Record<string, unknown>;

// L'appareil de chiffrement, vu des lectures : il rend un événement chiffré en
// clair, un événement en clair tel quel, et `undefined` pour un événement
// qu'il ne sait pas déchiffrer. Le clair se valide ensuite comme un événement
// reçu en clair.
export interface EventDecryptor {
  decryptEvent(roomId: string, event: MatrixEvent): Promise<unknown>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseEvent(json: unknown): FetchedEvent {
  if (
    isRecord(json) &&
    typeof json.event_id === "string" &&
    typeof json.sender === "string" &&
    isRecord(json.content)
  ) {
    return {
      eventId: json.event_id,
      sender: json.sender,
      content: json.content,
    };
  }
  throw new Error("Tchap : événement invalide");
}

export async function fetchEvent(
  account: TchapAccount,
  roomId: string,
  eventId: string,
  decryptor: EventDecryptor,
  { fetch, timeoutMs = 10_000 }: RequestOptions,
): Promise<FetchedEvent> {
  const room = encodeURIComponent(roomId);
  const event = encodeURIComponent(eventId);
  const response = await fetch(
    `${homeserverBase(account)}/_matrix/client/v3/rooms/${room}/event/${event}`,
    {
      method: "GET",
      headers: { authorization: `Bearer ${account.accessToken}` },
      signal: AbortSignal.timeout(timeoutMs),
    },
  );
  if (!response.ok) throw new Error(`Tchap en ${response.status}`);
  const json: unknown = await response.json();
  const plain = isRecord(json)
    ? await decryptor.decryptEvent(roomId, json)
    : json;
  if (plain === undefined) throw new Error("Tchap : événement indéchiffrable");
  return parseEvent(plain);
}

// Une réponse indéchiffrable est écartée du fil.
async function parseChunk(
  json: unknown,
  roomId: string,
  decryptor: EventDecryptor,
): Promise<FetchedEvent[]> {
  if (!isRecord(json) || !Array.isArray(json.chunk)) {
    throw new Error("Tchap : fil invalide");
  }
  const events: FetchedEvent[] = [];
  const chunk: unknown[] = json.chunk;
  for (const event of chunk) {
    const plain = isRecord(event)
      ? await decryptor.decryptEvent(roomId, event)
      : event;
    if (plain !== undefined) events.push(parseEvent(plain));
  }
  return events;
}

// Une page d'événements lue à rebours, rendue de la plus ancienne à la plus
// récente.
async function fetchChunk(
  account: TchapAccount,
  path: string,
  roomId: string,
  decryptor: EventDecryptor,
  { fetch, timeoutMs = 10_000 }: RequestOptions,
): Promise<FetchedEvent[]> {
  const response = await fetch(`${homeserverBase(account)}${path}`, {
    method: "GET",
    headers: { authorization: `Bearer ${account.accessToken}` },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`Tchap en ${response.status}`);
  const events = await parseChunk(await response.json(), roomId, decryptor);
  return events.reverse();
}

// Les dernières réponses d'un fil, sans sa racine, de la plus ancienne à la
// plus récente.
export async function fetchThread(
  account: TchapAccount,
  roomId: string,
  rootId: string,
  limit: number,
  decryptor: EventDecryptor,
  options: RequestOptions,
): Promise<FetchedEvent[]> {
  const room = encodeURIComponent(roomId);
  const root = encodeURIComponent(rootId);
  return fetchChunk(
    account,
    `/_matrix/client/v1/rooms/${room}/relations/${root}/m.thread?limit=${limit}&dir=b`,
    roomId,
    decryptor,
    options,
  );
}

// Les messages qui portent un texte, en clair ou chiffrés : ni réaction, ni
// changement d'état du salon.
const MESSAGE_FILTER = encodeURIComponent(
  JSON.stringify({ types: ["m.room.message", "m.room.encrypted"] }),
);

// Les derniers messages du salon, fils compris, de la plus ancienne à la
// plus récente.
export async function fetchRecent(
  account: TchapAccount,
  roomId: string,
  limit: number,
  decryptor: EventDecryptor,
  options: RequestOptions,
): Promise<FetchedEvent[]> {
  const room = encodeURIComponent(roomId);
  return fetchChunk(
    account,
    `/_matrix/client/v3/rooms/${room}/messages?dir=b&limit=${limit}&filter=${MESSAGE_FILTER}`,
    roomId,
    decryptor,
    options,
  );
}
