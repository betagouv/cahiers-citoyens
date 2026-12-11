import type { FencedWriteResult } from "../lib/bot-api/epoch-fence";
import type {
  RoomRequest,
  RoomRequestStatus,
  SavedRooms,
} from "../lib/bot-api/room-request";
import type { StartDeps } from "./bot-deps";
import type { RoomSeal } from "./room-seal";

// Qui a autorisé un salon repris de l'ancienne variable : jamais un compte
// Matrix, qui commence par `@`.
export const ENV_APPROVER = "TCHAP_BOT_ROOM_IDS";

// Les salons de l'assistant, tels qu'en base, tenus à jour en mémoire par le
// seul worker qui écrit : une décision de l'admin compte dès le lot suivant,
// sans redémarrage. La base reste la seule source : la mémoire ne change
// qu'après une écriture acceptée.
export interface RoomRegistry {
  // Les salons où l'assistant agit, lus par `decide`.
  allowed: ReadonlySet<string>;
  status(roomId: string): RoomRequestStatus | undefined;
  allow(roomId: string, approvedBy: string): Promise<FencedWriteResult>;
  remove(roomId: string): Promise<FencedWriteResult>;
  track(request: RoomRequest): Promise<FencedWriteResult>;
}

export type RegistryDeps = Pick<
  StartDeps,
  "writeAllowedRoom" | "removeAllowedRoom" | "writeRoomRequest" | "now" | "log"
> & { epoch: number; seal: RoomSeal };

// Seules comptent les lignes dont le sceau se vérifie. Une autre ligne est
// journalisée ici, une fois par démarrage, puis ignorée.
export function openRoomRegistry(
  saved: SavedRooms,
  deps: RegistryDeps,
): RoomRegistry {
  const { epoch, seal, log } = deps;
  const allowed = new Set<string>();
  for (const room of saved.allowed) {
    if (seal.verify(room)) {
      allowed.add(room.roomId);
    } else {
      log({ event: "bot.room-seal-invalid", room: room.roomId });
    }
  }
  const statuses = new Map(
    saved.requests.map(({ roomId, status }) => [roomId, status]),
  );
  return {
    allowed,
    status: (roomId) => statuses.get(roomId),
    async allow(roomId, approvedBy) {
      const approvedAt = new Date(deps.now()).toISOString();
      const result = await deps.writeAllowedRoom(
        epoch,
        seal.seal({ roomId, approvedBy, approvedAt }),
      );
      if (result === "written") {
        allowed.add(roomId);
        log({ event: "bot.room-allowed", room: roomId, by: approvedBy });
      }
      return result;
    },
    async remove(roomId) {
      const result = await deps.removeAllowedRoom(epoch, roomId);
      if (result === "written") {
        allowed.delete(roomId);
        log({ event: "bot.room-removed", room: roomId });
      }
      return result;
    },
    async track(request) {
      const result = await deps.writeRoomRequest(epoch, request);
      if (result === "written") statuses.set(request.roomId, request.status);
      return result;
    },
  };
}

// Les salons encore listés dans `TCHAP_BOT_ROOM_IDS` entrent en base, scellés,
// à chaque démarrage : un salon déjà inscrit avec un sceau valide ne change
// pas. Une fois la variable supprimée, il ne se passe plus rien.
export async function migrateEnvRooms(
  registry: RoomRegistry,
  envRoomIds: ReadonlySet<string>,
): Promise<void> {
  for (const roomId of envRoomIds) {
    if (!registry.allowed.has(roomId)) {
      await registry.allow(roomId, ENV_APPROVER);
    }
  }
}
