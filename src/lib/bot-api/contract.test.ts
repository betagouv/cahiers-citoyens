import { access } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  BOT_API_PATHS,
  parseAuditRow,
  parsePageTarget,
  parseReportStatusChange,
  parseSyncToken,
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

describe("parseSyncToken", () => {
  it("lit le jeton", () => {
    expect(parseSyncToken({ value: "s2" })).toBe("s2");
  });

  it.each([null, "s2", {}, { value: "" }, { value: 2 }])(
    "refuse %j",
    (body) => {
      expect(parseSyncToken(body)).toBeUndefined();
    },
  );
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
