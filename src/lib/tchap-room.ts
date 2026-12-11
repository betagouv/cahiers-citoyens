// État et membres d'un salon, lus au nom du compte de service. Le jeton ne
// doit jamais apparaître dans un log ni une erreur.

import {
  type RequestOptions,
  type TchapAccount,
  homeserverBase,
} from "./tchap";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function roomUrl(account: TchapAccount, roomId: string, path: string): string {
  const room = encodeURIComponent(roomId);
  return `${homeserverBase(account)}/_matrix/client/v3/rooms/${room}/${path}`;
}

// Le contenu de l'état `eventType` du salon, à la clé d'état vide ;
// `undefined` quand le salon n'en a pas (404).
export async function fetchStateContent(
  account: TchapAccount,
  roomId: string,
  eventType: string,
  { fetch, timeoutMs = 10_000 }: RequestOptions,
): Promise<Record<string, unknown> | undefined> {
  const type = encodeURIComponent(eventType);
  const response = await fetch(roomUrl(account, roomId, `state/${type}/`), {
    method: "GET",
    headers: { authorization: `Bearer ${account.accessToken}` },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (response.status === 404) return undefined;
  if (!response.ok) throw new Error(`Tchap en ${response.status}`);
  const json: unknown = await response.json();
  if (!isRecord(json)) throw new Error("Tchap : état de salon invalide");
  return json;
}

// Le nombre de membres d'un salon où le compte n'est qu'invité, par le
// résumé de salon de Matrix 1.15. `undefined` quand le serveur ne le donne
// pas : l'information n'est qu'un confort.
export async function fetchJoinedMemberCount(
  account: TchapAccount,
  roomId: string,
  { fetch, timeoutMs = 10_000 }: RequestOptions,
): Promise<number | undefined> {
  const room = encodeURIComponent(roomId);
  const response = await fetch(
    `${homeserverBase(account)}/_matrix/client/v1/room_summary/${room}`,
    {
      method: "GET",
      headers: { authorization: `Bearer ${account.accessToken}` },
      signal: AbortSignal.timeout(timeoutMs),
    },
  );
  if (!response.ok) return undefined;
  const json: unknown = await response.json();
  return isRecord(json) &&
    typeof json.num_joined_members === "number" &&
    Number.isSafeInteger(json.num_joined_members)
    ? json.num_joined_members
    : undefined;
}

// Un membre présent ou invité.
export interface RoomMember {
  userId: string;
  membership: "join" | "invite";
}

function parseMember(event: unknown): RoomMember[] {
  if (
    !isRecord(event) ||
    typeof event.state_key !== "string" ||
    !isRecord(event.content)
  ) {
    return [];
  }
  const { membership } = event.content;
  return membership === "join" || membership === "invite"
    ? [{ userId: event.state_key, membership }]
    : [];
}

// Les membres présents et invités, lus au moment de l'appel.
export async function fetchRoomMembers(
  account: TchapAccount,
  roomId: string,
  { fetch, timeoutMs = 10_000 }: RequestOptions,
): Promise<RoomMember[]> {
  const response = await fetch(
    roomUrl(account, roomId, "members?not_membership=leave"),
    {
      method: "GET",
      headers: { authorization: `Bearer ${account.accessToken}` },
      signal: AbortSignal.timeout(timeoutMs),
    },
  );
  if (!response.ok) throw new Error(`Tchap en ${response.status}`);
  const json: unknown = await response.json();
  if (!isRecord(json) || !Array.isArray(json.chunk)) {
    throw new Error("Tchap : membres invalides");
  }
  const chunk: unknown[] = json.chunk;
  return chunk.flatMap(parseMember);
}
