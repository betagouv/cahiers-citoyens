import { sql } from "drizzle-orm";
import type { Database } from "../../db/client";
import { botRoomRequests, botRooms } from "../../db/schema";
import { type FencedWriteResult, epochFence } from "./epoch-fence";
import type { RoomRequest, SavedRooms, SealedRoom } from "./room-request";

// Lu par le worker, avec son accès en lecture seule.
export async function readRooms(db: Database): Promise<SavedRooms> {
  const allowed = await db
    .select({
      roomId: botRooms.roomId,
      approvedBy: botRooms.approvedBy,
      approvedAt: botRooms.approvedAt,
      mac: botRooms.mac,
    })
    .from(botRooms);
  const requests = await db
    .select({ roomId: botRoomRequests.roomId, status: botRoomRequests.status })
    .from(botRoomRequests);
  return {
    allowed: allowed.map((row) => ({
      ...row,
      approvedAt: row.approvedAt.toISOString(),
    })),
    requests,
  };
}

function written(rows: unknown[]): FencedWriteResult {
  return rows.length > 0 ? "written" : "superseded";
}

// Le site enregistre le sceau tel que le worker l'a calculé : il ne sait pas
// en produire un.
export async function writeAllowedRoom(
  db: Database,
  epoch: number,
  { roomId, approvedBy, approvedAt, mac }: SealedRoom,
): Promise<FencedWriteResult> {
  return written(
    await db.execute(sql`
    with fence as (
      ${epochFence(epoch)}
    )
    insert into ${botRooms} (room_id, approved_by, approved_at, mac)
    select ${roomId}, ${approvedBy}, ${approvedAt}::timestamptz, ${mac}
    where exists (select 1 from fence)
    on conflict (room_id) do update set
      approved_by = excluded.approved_by,
      approved_at = excluded.approved_at,
      mac = excluded.mac
    returning room_id`),
  );
}

// Un salon déjà absent compte comme retiré.
export async function deleteAllowedRoom(
  db: Database,
  epoch: number,
  roomId: string,
): Promise<FencedWriteResult> {
  return written(
    await db.execute(sql`
    with fence as (
      ${epochFence(epoch)}
    ), removed as (
      delete from ${botRooms}
      where room_id = ${roomId} and exists (select 1 from fence)
    )
    select 1 from fence`),
  );
}

// Une demande en attente repart de zéro ; une demande tranchée prend la date
// de la décision.
export async function writeRoomRequest(
  db: Database,
  epoch: number,
  request: RoomRequest,
): Promise<FencedWriteResult> {
  const decidedBy = request.status === "pending" ? null : request.decidedBy;
  const decidedAt = request.status === "pending" ? sql`null` : sql`now()`;
  return written(
    await db.execute(sql`
    with fence as (
      ${epochFence(epoch)}
    )
    insert into ${botRoomRequests} (room_id, inviter, status, requested_at, decided_by, decided_at)
    select ${request.roomId}, ${request.inviter}, ${request.status}, now(), ${decidedBy}, ${decidedAt}
    where exists (select 1 from fence)
    on conflict (room_id) do update set
      inviter = excluded.inviter,
      status = excluded.status,
      requested_at = case when excluded.status = 'pending'
        then excluded.requested_at else ${botRoomRequests.requestedAt} end,
      decided_by = excluded.decided_by,
      decided_at = excluded.decided_at
    returning room_id`),
  );
}
