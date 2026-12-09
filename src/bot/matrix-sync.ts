import { type Fetch, type TchapAccount, homeserverBase } from "../lib/tchap";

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

export type RoomEvent = RoomMessage | RoomReaction;

export interface SyncBatch {
  nextBatch: string;
  // Dans l'ordre de la chronologie de chaque salon.
  events: RoomEvent[];
  invitedRoomIds: string[];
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

function parseMessage(roomId: string, event: unknown): RoomMessage[] {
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
  if (content.msgtype !== "m.text" || !isString(content.body)) return [];
  const relation = content["m.relates_to"];
  if (isEdit(relation)) return [];
  return [
    {
      kind: "message",
      roomId,
      eventId: event.event_id,
      sender: event.sender,
      body: content.body,
      formattedBody: isString(content.formatted_body)
        ? content.formatted_body
        : undefined,
      mentionedUserIds: mentionedUserIds(content["m.mentions"]),
      threadRootId: threadRootId(relation),
    },
  ];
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

export function parseSyncResponse(json: unknown): SyncBatch {
  if (!isRecord(json) || !isString(json.next_batch)) {
    throw new Error("Tchap : réponse de synchronisation invalide");
  }
  const rooms = isRecord(json.rooms) ? json.rooms : {};
  const joined = isRecord(rooms.join) ? rooms.join : {};
  return {
    nextBatch: json.next_batch,
    events: Object.entries(joined).flatMap(([roomId, room]) =>
      timelineEvents(room).flatMap((event) => parseEvent(roomId, event)),
    ),
    invitedRoomIds: isRecord(rooms.invite) ? Object.keys(rooms.invite) : [],
  };
}

// Un passage de `/sync`. Sans jeton `since`, répond tout de suite, sans
// historique : l'assistant ne répond pas aux messages d'avant son démarrage.
export async function syncOnce(
  account: TchapAccount,
  since: string | undefined,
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
  return parseSyncResponse(await response.json());
}
