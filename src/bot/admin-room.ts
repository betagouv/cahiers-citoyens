import type { StartDeps } from "./bot-deps";

export type AdminRoomDeps = Pick<
  StartDeps,
  | "directRooms"
  | "saveDirectRooms"
  | "createDirectRoom"
  | "members"
  | "stateContent"
>;

// Rend le salon de conversation privée avec un admin.
export type AdminRoom = (adminId: string) => Promise<string>;

// Un salon où l'assistant est encore, avec l'admin présent ou invité, et
// chiffré. Un salon illisible (l'assistant en est sorti) ne sert plus.
async function usable(
  roomId: string,
  adminId: string,
  deps: AdminRoomDeps,
): Promise<boolean> {
  try {
    const members = await deps.members(roomId);
    const encryption = await deps.stateContent(roomId, "m.room.encryption");
    return (
      encryption !== undefined &&
      members.some(({ userId }) => userId === adminId)
    );
  } catch {
    return false;
  }
}

// Le salon se retrouve dans la liste `m.direct` du compte, comme chez un
// client Matrix : aucune copie en base. À défaut, l'assistant en crée un,
// chiffré, et l'y inscrit. Le salon ne donne aucun droit : seule compte la
// réaction d'un compte de `TCHAP_ADMIN_IDS`, où qu'elle soit posée.
export function adminRooms(botUserId: string, deps: AdminRoomDeps): AdminRoom {
  const known = new Map<string, string>();
  async function find(adminId: string): Promise<string> {
    const direct = await deps.directRooms(botUserId);
    const candidates = [...(direct[adminId] ?? [])].reverse();
    for (const roomId of candidates) {
      if (await usable(roomId, adminId, deps)) return roomId;
    }
    const roomId = await deps.createDirectRoom(adminId);
    await deps.saveDirectRooms(botUserId, {
      ...direct,
      [adminId]: [...(direct[adminId] ?? []), roomId],
    });
    return roomId;
  }
  return async (adminId) => {
    const cached = known.get(adminId);
    if (cached !== undefined) return cached;
    const roomId = await find(adminId);
    known.set(adminId, roomId);
    return roomId;
  };
}
