import { access } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  BOT_API_PATHS,
  parseAuditRow,
  parseCryptoState,
  parsePageTarget,
  parseReportStatusChange,
  parseRoomRemoval,
  parseRoomRequest,
  parseSealedRoom,
} from "./contract";

const AUDIT = {
  matrixUser: "@modo:matrix.test",
  room: "!equipe:matrix.test",
  tool: "hide_page",
  params: { notebookId: "CC_A", page: "3" },
  outcome: "hidden",
};

describe("BOT_API_PATHS", () => {
  it.each(Object.values(BOT_API_PATHS))(
    "%s a sa route sous src/app",
    async (path) => {
      await expect(
        access(join(import.meta.dirname, "../../app", path, "route.ts")),
      ).resolves.toBeUndefined();
    },
  );
});

describe("parsePageTarget", () => {
  it("lit le cahier et la page", () => {
    expect(parsePageTarget({ notebookId: "CC_A", page: 3 })).toEqual({
      notebookId: "CC_A",
      page: 3,
    });
  });

  it.each([
    null,
    [],
    "CC_A",
    { page: 3 },
    { notebookId: "", page: 3 },
    { notebookId: "x".repeat(1001), page: 3 },
    { notebookId: "CC_A" },
    { notebookId: "CC_A", page: "3" },
    { notebookId: "CC_A", page: 0 },
    { notebookId: "CC_A", page: 1.5 },
  ])("refuse %j", (body) => {
    expect(parsePageTarget(body)).toBeUndefined();
  });
});

describe("parseAuditRow", () => {
  it("lit une ligne sans confirmation", () => {
    expect(parseAuditRow(AUDIT)).toEqual(AUDIT);
  });

  it("lit une ligne confirmée", () => {
    const row = { ...AUDIT, confirmedBy: "@modo:matrix.test" };

    expect(parseAuditRow(row)).toEqual(row);
  });

  it.each([
    null,
    { ...AUDIT, matrixUser: undefined },
    { ...AUDIT, room: 1 },
    { ...AUDIT, tool: "" },
    { ...AUDIT, outcome: "x".repeat(1001) },
    { ...AUDIT, params: undefined },
    { ...AUDIT, params: ["CC_A"] },
    { ...AUDIT, params: { page: 3 } },
    { ...AUDIT, params: { page: "x".repeat(1001) } },
    { ...AUDIT, confirmedBy: "" },
  ])("refuse %j", (body) => {
    expect(parseAuditRow(body)).toBeUndefined();
  });
});

describe("parseCryptoState", () => {
  const STATE = {
    epoch: 3,
    token: "s2",
    deviceId: "BOTDEVICE",
    store: "c3RvY2s=",
  };

  it("lit la génération, le jeton et l'appareil", () => {
    expect(parseCryptoState(STATE)).toEqual({
      epoch: 3,
      token: "s2",
      device: { deviceId: "BOTDEVICE", store: "c3RvY2s=" },
    });
  });

  it.each([
    null,
    { value: "s2" },
    { ...STATE, epoch: undefined },
    { ...STATE, epoch: 0 },
    { ...STATE, epoch: 1.5 },
    { ...STATE, epoch: "3" },
    { ...STATE, token: "" },
    { ...STATE, deviceId: 2 },
    { ...STATE, store: undefined },
    { ...STATE, store: "" },
    { ...STATE, store: "c3RvY2s" },
    { ...STATE, store: "c3Rv Y2s=" },
    { ...STATE, store: "A".repeat(8 * 1024 * 1024 + 4) },
  ])("refuse %j", (body) => {
    expect(parseCryptoState(body)).toBeUndefined();
  });
});

describe("parseReportStatusChange", () => {
  const CHANGE = {
    reportId: "0B6C1F0E-3C1A-4D2B-9E8F-1A2B3C4D5E6F",
    status: "kept",
    handledBy: "@modo:matrix.test",
  };

  it("lit la décision d'un modérateur", () => {
    expect(parseReportStatusChange(CHANGE)).toEqual(CHANGE);
  });

  it.each([
    null,
    { ...CHANGE, reportId: "CC_A" },
    { ...CHANGE, reportId: 1 },
    { ...CHANGE, status: "open" },
    { ...CHANGE, handledBy: "" },
  ])("refuse %j", (body) => {
    expect(parseReportStatusChange(body)).toBeUndefined();
  });
});

describe("parseSealedRoom", () => {
  const ROOM = {
    epoch: 3,
    roomId: "!nord:matrix.test",
    approvedBy: "@admin:matrix.test",
    approvedAt: "2026-12-11T09:30:00.000Z",
    mac: "ONww8uKkUYIEndG/vmKyGYTRsQQ499g7poDYKM+cDwM=",
  };

  it("lit la génération et le salon scellé", () => {
    const { epoch, ...room } = ROOM;

    expect(parseSealedRoom(ROOM)).toEqual({ epoch, value: room });
  });

  it.each([
    null,
    { ...ROOM, epoch: 0 },
    { ...ROOM, roomId: "" },
    { ...ROOM, approvedBy: 1 },
    { ...ROOM, approvedAt: "2026-12-11" },
    { ...ROOM, approvedAt: "2026-12-11T09:30:00Z" },
    { ...ROOM, approvedAt: "hier" },
    { ...ROOM, mac: "" },
    { ...ROOM, mac: "ONww8uKkUYIEndG/vmKyGYTRsQQ499g7poDYKM+cDw==" },
    { ...ROOM, mac: 3 },
  ])("refuse %j", (body) => {
    expect(parseSealedRoom(body)).toBeUndefined();
  });
});

describe("parseRoomRemoval", () => {
  it("lit la génération et le salon", () => {
    expect(parseRoomRemoval({ epoch: 3, roomId: "!nord:matrix.test" })).toEqual(
      { epoch: 3, value: "!nord:matrix.test" },
    );
  });

  it.each([null, { epoch: 3 }, { roomId: "!nord:matrix.test" }])(
    "refuse %j",
    (body) => {
      expect(parseRoomRemoval(body)).toBeUndefined();
    },
  );
});

describe("parseRoomRequest", () => {
  const PENDING = {
    epoch: 3,
    status: "pending",
    roomId: "!nord:matrix.test",
    inviter: "@alice:matrix.test",
  };

  it("lit une demande en attente, puis tranchée", () => {
    expect(parseRoomRequest(PENDING)).toEqual({
      epoch: 3,
      value: {
        status: "pending",
        roomId: "!nord:matrix.test",
        inviter: "@alice:matrix.test",
      },
    });
    expect(
      parseRoomRequest({
        ...PENDING,
        status: "refused",
        decidedBy: "@admin:matrix.test",
      }),
    ).toEqual({
      epoch: 3,
      value: {
        status: "refused",
        roomId: "!nord:matrix.test",
        inviter: "@alice:matrix.test",
        decidedBy: "@admin:matrix.test",
      },
    });
  });

  it.each([
    null,
    { ...PENDING, epoch: -1 },
    { ...PENDING, roomId: "" },
    { ...PENDING, inviter: undefined },
    { ...PENDING, status: "allowed" },
    { ...PENDING, decidedBy: "@admin:matrix.test" },
    { ...PENDING, status: "accepted" },
    { ...PENDING, status: "expired", decidedBy: "" },
  ])("refuse %j", (body) => {
    expect(parseRoomRequest(body)).toBeUndefined();
  });
});
