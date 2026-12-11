// Conversations privées du compte de service : la liste `m.direct` de ses
// données de compte, et la création d'une conversation chiffrée. Le jeton ne
// doit jamais apparaître dans un log ni une erreur.

import {
  type RequestOptions,
  type TchapAccount,
  homeserverBase,
} from "./tchap";

// Par compte, les salons de conversation privée avec lui.
export type DirectRooms = Record<string, string[]>;

const MEGOLM = "m.megolm.v1.aes-sha2";

function directUrl(account: TchapAccount, userId: string): string {
  const user = encodeURIComponent(userId);
  return `${homeserverBase(account)}/_matrix/client/v3/user/${user}/account_data/m.direct`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseDirectRooms(json: unknown): DirectRooms {
  if (!isRecord(json)) return {};
  return Object.fromEntries(
    Object.entries(json).map(([userId, rooms]) => [
      userId,
      Array.isArray(rooms)
        ? rooms.filter((room): room is string => typeof room === "string")
        : [],
    ]),
  );
}

// Vide quand le compte n'a encore aucune conversation privée (404).
export async function fetchDirectRooms(
  account: TchapAccount,
  userId: string,
  { fetch, timeoutMs = 10_000 }: RequestOptions,
): Promise<DirectRooms> {
  const response = await fetch(directUrl(account, userId), {
    method: "GET",
    headers: { authorization: `Bearer ${account.accessToken}` },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (response.status === 404) return {};
  if (!response.ok) throw new Error(`Tchap en ${response.status}`);
  return parseDirectRooms(await response.json());
}

// Remplace toute la liste : l'appelant part de celle qu'il vient de lire.
export async function saveDirectRooms(
  account: TchapAccount,
  userId: string,
  rooms: DirectRooms,
  { fetch, timeoutMs = 10_000 }: RequestOptions,
): Promise<void> {
  const response = await fetch(directUrl(account, userId), {
    method: "PUT",
    headers: {
      authorization: `Bearer ${account.accessToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(rooms),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`Tchap en ${response.status}`);
}

function parseRoomId(json: unknown): string {
  if (isRecord(json) && typeof json.room_id === "string") return json.room_id;
  throw new Error("Tchap : réponse de création de salon invalide");
}

// Une conversation privée chiffrée dès sa création, où `inviteeId` est
// invité. Renvoie l'identifiant du salon.
export async function createDirectRoom(
  account: TchapAccount,
  inviteeId: string,
  { fetch, timeoutMs = 10_000 }: RequestOptions,
): Promise<string> {
  const response = await fetch(
    `${homeserverBase(account)}/_matrix/client/v3/createRoom`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${account.accessToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        is_direct: true,
        preset: "trusted_private_chat",
        invite: [inviteeId],
        initial_state: [
          {
            type: "m.room.encryption",
            state_key: "",
            content: { algorithm: MEGOLM },
          },
        ],
      }),
      signal: AbortSignal.timeout(timeoutMs),
    },
  );
  if (!response.ok) throw new Error(`Tchap en ${response.status}`);
  return parseRoomId(await response.json());
}
