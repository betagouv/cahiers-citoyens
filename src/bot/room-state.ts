// L'état d'un salon qui décide du chiffrement de ce qu'y envoie l'assistant :
// `m.room.encryption` et `m.room.history_visibility`.

export const MEGOLM = "m.megolm.v1.aes-sha2";

// Le chiffrement que déclare `m.room.encryption`. Un algorithme inconnu ou
// absent (événement caviardé) reste un salon chiffré, où l'assistant
// n'envoie rien.
export interface RoomEncryptionConfig {
  algorithm: string | undefined;
  rotationPeriodMs: number | undefined;
  rotationPeriodMessages: number | undefined;
}

export const HISTORY_VISIBILITIES = [
  "invited",
  "joined",
  "shared",
  "world_readable",
] as const;

export type HistoryVisibilityName = (typeof HISTORY_VISIBILITIES)[number];

// Ce qu'un lot de `/sync` apprend d'un salon ; un champ absent n'a pas changé.
export interface RoomStateChange {
  encryption?: RoomEncryptionConfig;
  historyVisibility?: HistoryVisibilityName;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function optionalNumber(value: unknown): number | undefined {
  return typeof value === "number" ? value : undefined;
}

export function parseEncryption(content: unknown): RoomEncryptionConfig {
  const fields = isRecord(content) ? content : {};
  return {
    algorithm:
      typeof fields.algorithm === "string" ? fields.algorithm : undefined,
    rotationPeriodMs: optionalNumber(fields.rotation_period_ms),
    rotationPeriodMessages: optionalNumber(fields.rotation_period_msgs),
  };
}

function isHistoryVisibility(value: unknown): value is HistoryVisibilityName {
  return HISTORY_VISIBILITIES.some((name) => name === value);
}

// `undefined` pour une valeur inconnue : le salon garde la précédente.
export function parseHistoryVisibility(
  content: unknown,
): HistoryVisibilityName | undefined {
  const value = isRecord(content) ? content.history_visibility : undefined;
  return isHistoryVisibility(value) ? value : undefined;
}

function applyStateEvent(change: RoomStateChange, event: unknown): void {
  if (!isRecord(event) || event.state_key !== "") return;
  if (event.type === "m.room.encryption") {
    change.encryption = parseEncryption(event.content);
  }
  if (event.type === "m.room.history_visibility") {
    const visibility = parseHistoryVisibility(event.content);
    if (visibility !== undefined) change.historyVisibility = visibility;
  }
}

function events(section: unknown): unknown[] {
  return isRecord(section) && Array.isArray(section.events)
    ? section.events
    : [];
}

// L'état de chaque salon rejoint, d'après `state` (l'état avant la
// chronologie) puis la chronologie : le plus récent l'emporte.
export function roomStateChanges(
  json: Record<string, unknown>,
): Record<string, RoomStateChange> {
  const rooms = isRecord(json.rooms) ? json.rooms : {};
  const joined = isRecord(rooms.join) ? rooms.join : {};
  const changes: Record<string, RoomStateChange> = {};
  for (const [roomId, room] of Object.entries(joined)) {
    if (!isRecord(room)) continue;
    const change: RoomStateChange = {};
    for (const event of [...events(room.state), ...events(room.timeline)]) {
      applyStateEvent(change, event);
    }
    if (Object.keys(change).length > 0) changes[roomId] = change;
  }
  return changes;
}
