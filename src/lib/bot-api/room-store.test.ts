import { beforeEach, describe, expect, it, vi } from "vitest";
import { createDatabase } from "../../db/client";
import {
  deleteAllowedRoom,
  readRooms,
  writeAllowedRoom,
  writeRoomRequest,
} from "./room-store";

const fake = await vi.hoisted(async () => {
  const { createFakePostgres } = await import("../../test/fake-postgres");
  return createFakePostgres();
});
vi.mock("postgres", () => ({ default: fake.connect }));

const db = createDatabase("postgres://test/app");

beforeEach(() => {
  fake.reset();
});

// Les espaces de la requête ne comptent pas.
function compact(sql: string): string {
  return sql.replace(/\s+/g, " ").trim();
}

const FENCE =
  'with fence as ( update "bot_state" set updated_at = now() where "bot_state"."key" = $1 and "bot_state"."value" = $2 returning 1 )';

const ROOM = {
  roomId: "!nord:matrix.test",
  approvedBy: "@admin:matrix.test",
  approvedAt: "2026-12-11T09:30:00.123Z",
  mac: "ONww8uKkUYIEndG/vmKyGYTRsQQ499g7poDYKM+cDwM=",
};

describe("readRooms", () => {
  it("relit les salons, leur date en ISO telle que scellée, et l'état des demandes", async () => {
    fake.reply(
      [
        [
          "!nord:matrix.test",
          "@admin:matrix.test",
          "2026-12-11 09:30:00.123+00",
          ROOM.mac,
        ],
      ],
      [["!sud:matrix.test", "refused"]],
    );

    await expect(readRooms(db)).resolves.toEqual({
      allowed: [ROOM],
      requests: [{ roomId: "!sud:matrix.test", status: "refused" }],
    });
    expect(fake.queries.map(({ sql }) => sql)).toEqual([
      'select "room_id", "approved_by", "approved_at", "mac" from "bot_rooms"',
      'select "room_id", "status" from "bot_room_requests"',
    ]);
  });
});

describe("writeAllowedRoom", () => {
  it("inscrit le salon et son sceau tels quels, sous la génération qui a la main", async () => {
    fake.reply([{ room_id: ROOM.roomId }]);

    await expect(writeAllowedRoom(db, 4, ROOM)).resolves.toBe("written");
    expect(compact(fake.queries[0].sql)).toBe(
      `${FENCE} insert into "bot_rooms" (room_id, approved_by, approved_at, mac) select $3, $4, $5::timestamptz, $6 where exists (select 1 from fence) on conflict (room_id) do update set approved_by = excluded.approved_by, approved_at = excluded.approved_at, mac = excluded.mac returning room_id`,
    );
    expect(fake.queries[0].params).toEqual([
      "worker.epoch",
      "4",
      ROOM.roomId,
      ROOM.approvedBy,
      ROOM.approvedAt,
      ROOM.mac,
    ]);
  });

  it("n'écrit rien sous une génération dépassée", async () => {
    fake.reply([]);

    await expect(writeAllowedRoom(db, 4, ROOM)).resolves.toBe("superseded");
  });
});

describe("deleteAllowedRoom", () => {
  it("retire le salon sous la génération qui a la main, même déjà absent", async () => {
    fake.reply([{ "?column?": 1 }]);

    await expect(deleteAllowedRoom(db, 4, ROOM.roomId)).resolves.toBe(
      "written",
    );
    expect(compact(fake.queries[0].sql)).toBe(
      `${FENCE}, removed as ( delete from "bot_rooms" where room_id = $3 and exists (select 1 from fence) ) select 1 from fence`,
    );
  });

  it("ne retire rien sous une génération dépassée", async () => {
    fake.reply([]);

    await expect(deleteAllowedRoom(db, 4, ROOM.roomId)).resolves.toBe(
      "superseded",
    );
  });
});

describe("writeRoomRequest", () => {
  const UPSERT =
    'where exists (select 1 from fence) on conflict (room_id) do update set inviter = excluded.inviter, status = excluded.status, requested_at = case when excluded.status = \'pending\' then excluded.requested_at else "bot_room_requests"."requested_at" end, decided_by = excluded.decided_by, decided_at = excluded.decided_at returning room_id';

  it("garde une demande en attente, sans décision", async () => {
    fake.reply([{ room_id: ROOM.roomId }]);

    await expect(
      writeRoomRequest(db, 4, {
        status: "pending",
        roomId: ROOM.roomId,
        inviter: "@alice:matrix.test",
      }),
    ).resolves.toBe("written");
    expect(compact(fake.queries[0].sql)).toBe(
      `${FENCE} insert into "bot_room_requests" (room_id, inviter, status, requested_at, decided_by, decided_at) select $3, $4, $5, now(), $6, null ${UPSERT}`,
    );
    expect(fake.queries[0].params.slice(2)).toEqual([
      ROOM.roomId,
      "@alice:matrix.test",
      "pending",
      null,
    ]);
  });

  it("inscrit la décision de l'admin, datée par la base", async () => {
    fake.reply([]);

    await expect(
      writeRoomRequest(db, 4, {
        status: "accepted",
        roomId: ROOM.roomId,
        inviter: "@alice:matrix.test",
        decidedBy: "@admin:matrix.test",
      }),
    ).resolves.toBe("superseded");
    expect(compact(fake.queries[0].sql)).toContain(
      "select $3, $4, $5, now(), $6, now()",
    );
    expect(fake.queries[0].params.slice(5)).toEqual(["@admin:matrix.test"]);
  });
});
