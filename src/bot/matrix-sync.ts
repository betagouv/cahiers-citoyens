import { type Fetch, type TchapAccount, homeserverBase } from "../lib/tchap";
import type { EventDecryptor } from "../lib/tchap-account";
import { decryptTimelines } from "./decrypt-timelines";
import { type FileSource, parseFileSource } from "./file-source";
import { type RoomInvite, parseInvites } from "./room-invite";
import { type RoomStateChange, roomStateChanges } from "./room-state";

export interface RoomMessage {
  kind: "message";
  roomId: string;
  eventId: string;
  sender: string;
  body: string;
  formattedBody: string | undefined;
  mentionedUserIds: string[];
  // Racine du fil quand le message est posté dans un fil.
  threadRootId: string | undefined;
}

// Réaction (emoji) posée sur un message.
export interface RoomReaction {
  kind: "reaction";
  roomId: string;
  eventId: string;
  sender: string;
  targetEventId: string;
  key: string;
}

// Fichier posté dans un salon, en clair ou chiffré.
export interface RoomFile {
  kind: "file";
  roomId: string;
  eventId: string;
  sender: string;
  // Nom du fichier tel que posté, à défaut le texte du message.
  filename: string;
  source: FileSource;
  threadRootId: string | undefined;
}

export type RoomEvent = RoomMessage | RoomReaction | RoomFile;

// Ce que l'appareil de chiffrement lit dans chaque lot.
export interface SyncCryptoChanges {
  // Messages entre appareils (clés de salon, sessions Olm), tels que reçus.
  toDeviceEvents: Record<string, unknown>[];
  // Comptes dont les appareils ont changé, ou qui ne partagent plus de salon
  // chiffré.
  changedUserIds: string[];
  leftUserIds: string[];
  // Clés à usage unique encore disponibles sur le serveur, par algorithme.
  oneTimeKeyCounts: Record<string, number>;
  // `undefined` quand le serveur ne le dit pas.
  unusedFallbackKeyTypes: string[] | undefined;
  // Chiffrement et visibilité de l'historique, par salon rejoint.
  roomStates: Record<string, RoomStateChange>;
}

// Les événements chiffrés y sont déjà en clair.
export interface SyncBatch {
  nextBatch: string;
  // Dans l'ordre de la chronologie de chaque salon.
  events: RoomEvent[];
  invites: RoomInvite[];
  // Salons que l'assistant a quittés, ou dont il a été exclu ou banni.
  leftRoomIds: string[];
}

// L'appareil de chiffrement, vu de `/sync`.
export interface SyncDevice extends EventDecryptor {
  receiveSync(changes: SyncCryptoChanges): Promise<void>;
}

// Le serveur garde la requête ouverte jusqu'à `timeout` : on lui laisse cette
// marge pour répondre avant d'abandonner.
const HTTP_MARGIN_MS = 15_000;

// Premier passage : aucun événement de l'historique, seulement le jeton.
const NO_HISTORY_FILTER = JSON.stringify({ room: { timeline: { limit: 0 } } });

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function mentionedUserIds(mentions: unknown): string[] {
  if (!isRecord(mentions) || !Array.isArray(mentions.user_ids)) return [];
  const ids: unknown[] = mentions.user_ids;
  return ids.every(isString) ? ids : [];
}

function threadRootId(relation: unknown): string | undefined {
  return isRecord(relation) &&
    relation.rel_type === "m.thread" &&
    isString(relation.event_id)
    ? relation.event_id
    : undefined;
}

// Une modification reprend le texte du message : y répondre ferait doublon.
function isEdit(relation: unknown): boolean {
  return isRecord(relation) && relation.rel_type === "m.replace";
}

function parseText(
  roomId: string,
  eventId: string,
  sender: string,
  content: Record<string, unknown>,
): RoomMessage[] {
  if (!isString(content.body)) return [];
  const relation = content["m.relates_to"];
  return [
    {
      kind: "message",
      roomId,
      eventId,
      sender,
      body: content.body,
      formattedBody: isString(content.formatted_body)
        ? content.formatted_body
        : undefined,
      mentionedUserIds: mentionedUserIds(content["m.mentions"]),
      threadRootId: threadRootId(relation),
    },
  ];
}

function parseFile(
  roomId: string,
  eventId: string,
  sender: string,
  content: Record<string, unknown>,
): RoomFile[] {
  const filename = isString(content.filename) ? content.filename : content.body;
  const source = parseFileSource(content);
  if (source === undefined || !isString(filename)) return [];
  return [
    {
      kind: "file",
      roomId,
      eventId,
      sender,
      filename,
      source,
      threadRootId: threadRootId(content["m.relates_to"]),
    },
  ];
}

function parseMessage(
  roomId: string,
  event: unknown,
): (RoomMessage | RoomFile)[] {
  if (
    !isRecord(event) ||
    event.type !== "m.room.message" ||
    !isString(event.event_id) ||
    !isString(event.sender) ||
    !isRecord(event.content)
  ) {
    return [];
  }
  const { content } = event;
  if (isEdit(content["m.relates_to"])) return [];
  switch (content.msgtype) {
    case "m.text":
      return parseText(roomId, event.event_id, event.sender, content);
    case "m.file":
      return parseFile(roomId, event.event_id, event.sender, content);
    default:
      return [];
  }
}

function parseReaction(roomId: string, event: unknown): RoomReaction[] {
  if (
    !isRecord(event) ||
    event.type !== "m.reaction" ||
    !isString(event.event_id) ||
    !isString(event.sender) ||
    !isRecord(event.content)
  ) {
    return [];
  }
  const relation = event.content["m.relates_to"];
  if (
    !isRecord(relation) ||
    relation.rel_type !== "m.annotation" ||
    !isString(relation.event_id) ||
    !isString(relation.key)
  ) {
    return [];
  }
  return [
    {
      kind: "reaction",
      roomId,
      eventId: event.event_id,
      sender: event.sender,
      targetEventId: relation.event_id,
      key: relation.key,
    },
  ];
}

function parseEvent(roomId: string, event: unknown): RoomEvent[] {
  return [...parseMessage(roomId, event), ...parseReaction(roomId, event)];
}

function timelineEvents(room: unknown): unknown[] {
  if (!isRecord(room) || !isRecord(room.timeline)) return [];
  const { events } = room.timeline;
  return Array.isArray(events) ? events : [];
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter(isString) : [];
}

function keyCounts(value: unknown): Record<string, number> {
  if (!isRecord(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, number] => typeof entry[1] === "number",
    ),
  );
}

export function parseCryptoChanges(
  json: Record<string, unknown>,
): SyncCryptoChanges {
  const toDevice = isRecord(json.to_device) ? json.to_device.events : [];
  const deviceLists = isRecord(json.device_lists) ? json.device_lists : {};
  const fallback = json.device_unused_fallback_key_types;
  return {
    toDeviceEvents: Array.isArray(toDevice) ? toDevice.filter(isRecord) : [],
    changedUserIds: stringList(deviceLists.changed),
    leftUserIds: stringList(deviceLists.left),
    oneTimeKeyCounts: keyCounts(json.device_one_time_keys_count),
    unusedFallbackKeyTypes: Array.isArray(fallback)
      ? stringList(fallback)
      : undefined,
    roomStates: roomStateChanges(json),
  };
}

const INVALID_SYNC = "Tchap : réponse de synchronisation invalide";

export function parseSyncResponse(json: unknown): SyncBatch {
  if (!isRecord(json) || !isString(json.next_batch)) {
    throw new Error(INVALID_SYNC);
  }
  const rooms = isRecord(json.rooms) ? json.rooms : {};
  const joined = isRecord(rooms.join) ? rooms.join : {};
  return {
    nextBatch: json.next_batch,
    events: Object.entries(joined).flatMap(([roomId, room]) =>
      timelineEvents(room).flatMap((event) => parseEvent(roomId, event)),
    ),
    invites: parseInvites(rooms.invite),
    leftRoomIds: isRecord(rooms.leave) ? Object.keys(rooms.leave) : [],
  };
}

// Un passage de `/sync`. Sans jeton `since`, répond tout de suite, sans
// historique : l'assistant ne répond pas aux messages d'avant son démarrage.
// L'appareil reçoit les clés du lot avant de déchiffrer ses événements : une
// clé de salon arrive souvent dans le même lot que le premier message.
export async function syncOnce(
  account: TchapAccount,
  since: string | undefined,
  device: SyncDevice,
  { fetch, timeoutMs }: { fetch: Fetch; timeoutMs: number },
): Promise<SyncBatch> {
  const params = new URLSearchParams(
    since === undefined
      ? { timeout: "0", filter: NO_HISTORY_FILTER }
      : { timeout: String(timeoutMs), since },
  );
  const pollMs = since === undefined ? 0 : timeoutMs;
  const response = await fetch(
    `${homeserverBase(account)}/_matrix/client/v3/sync?${params}`,
    {
      method: "GET",
      headers: { authorization: `Bearer ${account.accessToken}` },
      signal: AbortSignal.timeout(pollMs + HTTP_MARGIN_MS),
    },
  );
  if (!response.ok) throw new Error(`Tchap en ${response.status}`);
  const json: unknown = await response.json();
  if (!isRecord(json)) throw new Error(INVALID_SYNC);
  await device.receiveSync(parseCryptoChanges(json));
  return parseSyncResponse(await decryptTimelines(json, device));
}
