import type { EventDecryptor } from "../lib/tchap-account";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function decryptRoom(
  roomId: string,
  room: unknown,
  decryptor: EventDecryptor,
): Promise<unknown> {
  if (
    !isRecord(room) ||
    !isRecord(room.timeline) ||
    !Array.isArray(room.timeline.events)
  ) {
    return room;
  }
  const timeline: unknown[] = room.timeline.events;
  const events: unknown[] = [];
  for (const event of timeline) {
    const plain = isRecord(event)
      ? await decryptor.decryptEvent(roomId, event)
      : event;
    if (plain !== undefined) events.push(plain);
  }
  return { ...room, timeline: { ...room.timeline, events } };
}

// La réponse de `/sync`, où chaque événement chiffré des salons rejoints est
// remplacé par son clair, à sa place dans la chronologie. Un événement que
// l'appareil ne sait pas déchiffrer en est retiré.
export async function decryptTimelines(
  json: unknown,
  decryptor: EventDecryptor,
): Promise<unknown> {
  if (!isRecord(json) || !isRecord(json.rooms) || !isRecord(json.rooms.join)) {
    return json;
  }
  const join: Record<string, unknown> = {};
  for (const [roomId, room] of Object.entries(json.rooms.join)) {
    join[roomId] = await decryptRoom(roomId, room, decryptor);
  }
  return { ...json, rooms: { ...json.rooms, join } };
}
