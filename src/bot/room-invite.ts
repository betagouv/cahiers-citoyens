// Une invitation reçue par `/sync`, avec ce que le serveur montre du salon
// avant d'y entrer (`invite_state`).
export interface RoomInvite {
  roomId: string;
  // L'expéditeur de l'invitation, quand le serveur le donne.
  inviter: string | undefined;
  name: string | undefined;
  encrypted: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function strippedState(room: unknown): Record<string, unknown>[] {
  if (!isRecord(room) || !isRecord(room.invite_state)) return [];
  const { events } = room.invite_state;
  return Array.isArray(events) ? events.filter(isRecord) : [];
}

function contentOf(
  events: Record<string, unknown>[],
  type: string,
): Record<string, unknown> | undefined {
  const content = events.find((event) => event.type === type)?.content;
  return isRecord(content) ? content : undefined;
}

function inviterOf(events: Record<string, unknown>[]): string | undefined {
  const invite = events.find(
    (event) =>
      event.type === "m.room.member" &&
      isRecord(event.content) &&
      event.content.membership === "invite",
  );
  return typeof invite?.sender === "string" ? invite.sender : undefined;
}

function parseInvite(roomId: string, room: unknown): RoomInvite {
  const events = strippedState(room);
  const name = contentOf(events, "m.room.name")?.name;
  return {
    roomId,
    inviter: inviterOf(events),
    name: typeof name === "string" && name.trim() !== "" ? name : undefined,
    encrypted: contentOf(events, "m.room.encryption") !== undefined,
  };
}

// `rooms.invite` de `/sync`.
export function parseInvites(invites: unknown): RoomInvite[] {
  if (!isRecord(invites)) return [];
  return Object.entries(invites).map(([roomId, room]) =>
    parseInvite(roomId, room),
  );
}
