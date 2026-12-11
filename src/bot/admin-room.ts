import type { StartDeps } from "./bot-deps";
import type { DirectRooms } from "../lib/tchap-direct";
import { errorMessage } from "./respond";

export type AdminRoomDeps = Pick<
  StartDeps,
  | "directRooms"
  | "saveDirectRooms"
  | "createDirectRoom"
  | "members"
  | "stateContent"
  | "log"
>;

// Les conversations privées de l'assistant avec les admins.
export interface AdminRooms {
  // Celles déjà retrouvées ou créées, lues par `decide` : un admin y parle à
  // l'assistant comme dans un salon autorisé, sans le mentionner.
  ids: ReadonlySet<string>;
  // Rend la conversation avec un admin, créée au besoin.
  roomOf(adminId: string): Promise<string>;
}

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

async function existing(
  direct: DirectRooms,
  adminId: string,
  deps: AdminRoomDeps,
): Promise<string | undefined> {
  for (const roomId of [...(direct[adminId] ?? [])].reverse()) {
    if (await usable(roomId, adminId, deps)) return roomId;
  }
  return undefined;
}

// Le salon se retrouve dans la liste `m.direct` du compte, comme chez un
// client Matrix : aucune copie en base. Au démarrage, l'assistant y cherche
// la conversation de chaque admin, sans en créer ; à la première demande pour
// un admin qui n'en a pas, il en crée une, chiffrée, et l'y inscrit. Le salon
// ne donne aucun droit : seul compte le compte de `TCHAP_ADMIN_IDS` qui y
// écrit ou y réagit.
export async function openAdminRooms(
  botUserId: string,
  adminIds: ReadonlySet<string>,
  deps: AdminRoomDeps,
): Promise<AdminRooms> {
  const known = new Map<string, string>();
  const ids = new Set<string>();
  function remember(adminId: string, roomId: string): string {
    known.set(adminId, roomId);
    ids.add(roomId);
    return roomId;
  }
  // Une liste illisible au démarrage n'empêche pas de démarrer : la
  // conversation se retrouve à la première demande.
  if (adminIds.size > 0) {
    try {
      const direct = await deps.directRooms(botUserId);
      for (const adminId of adminIds) {
        const roomId = await existing(direct, adminId, deps);
        if (roomId !== undefined) remember(adminId, roomId);
      }
    } catch (error) {
      deps.log({ event: "bot.lookup-failed", error: errorMessage(error) });
    }
  }
  async function create(adminId: string, direct: DirectRooms) {
    const roomId = await deps.createDirectRoom(adminId);
    await deps.saveDirectRooms(botUserId, {
      ...direct,
      [adminId]: [...(direct[adminId] ?? []), roomId],
    });
    return roomId;
  }
  return {
    ids,
    async roomOf(adminId) {
      const cached = known.get(adminId);
      if (cached !== undefined) return cached;
      const direct = await deps.directRooms(botUserId);
      const roomId =
        (await existing(direct, adminId, deps)) ??
        (await create(adminId, direct));
      return remember(adminId, roomId);
    },
  };
}
