import { beforeEach, describe, expect, it, vi } from "vitest";
import { createDatabase } from "../../db/client";
import {
  insertReport,
  setReportEventId,
  setReportStatus,
} from "./report-store";

const fake = await vi.hoisted(async () => {
  const { createFakePostgres } = await import("../../test/fake-postgres");
  return createFakePostgres();
});
vi.mock("postgres", () => ({ default: fake.connect }));

const db = createDatabase("postgres://test/app");
const ID = "0b6c1f0e-3c1a-4d2b-9e8f-1a2b3c4d5e6f";
const NOW = new Date("2026-12-09T10:00:00Z");

beforeEach(() => {
  fake.reset();
});

describe("insertReport", () => {
  it("enregistre le signalement ouvert et renvoie son identifiant", async () => {
    fake.reply([[ID]]);

    await expect(
      insertReport(db, {
        notebookId: "CC_A",
        page: 3,
        reason: "image",
        comment: "Floue.",
      }),
    ).resolves.toBe(ID);
    expect(fake.queries[0]).toEqual({
      sql: 'insert into "reports" ("id", "notebook_id", "page", "reason", "comment", "created_at", "matrix_event_id", "status", "handled_by", "handled_at") values (default, $1, $2, $3, $4, default, default, default, default, default) returning "id"',
      params: ["CC_A", 3, "image", "Floue."],
    });
  });
});

describe("setReportEventId", () => {
  it("garde l'identifiant du message Tchap", async () => {
    await setReportEventId(db, ID, "$signalement");

    expect(fake.queries[0]).toEqual({
      sql: 'update "reports" set "matrix_event_id" = $1 where "reports"."id" = $2',
      params: ["$signalement", ID],
    });
  });
});

describe("setReportStatus", () => {
  it("masque : règle aussi les signalements ouverts de la même page", async () => {
    fake.reply([["autre"], [ID]]);

    await expect(
      setReportStatus(
        db,
        { reportId: ID, status: "hidden", handledBy: "@modo:matrix.test" },
        NOW,
      ),
    ).resolves.toBe("updated");
    expect(fake.queries[0]).toEqual({
      sql: 'update "reports" set "status" = $1, "handled_by" = $2, "handled_at" = $3 where ("reports"."id" = $4 or ("reports"."status" = $5 and ("reports"."notebook_id", "reports"."page") = (select notebook_id, page from reports where id = $6))) returning "id"',
      params: [
        "hidden",
        "@modo:matrix.test",
        NOW.toISOString(),
        ID,
        "open",
        ID,
      ],
    });
  });

  it("laisse en ligne : ne règle que le signalement tranché", async () => {
    fake.reply([[ID]]);

    await expect(
      setReportStatus(
        db,
        { reportId: ID, status: "kept", handledBy: "@modo:matrix.test" },
        NOW,
      ),
    ).resolves.toBe("updated");
    expect(fake.queries[0]).toEqual({
      sql: 'update "reports" set "status" = $1, "handled_by" = $2, "handled_at" = $3 where "reports"."id" = $4 returning "id"',
      params: ["kept", "@modo:matrix.test", NOW.toISOString(), ID],
    });
  });

  it("ne trouve pas un signalement inconnu", async () => {
    await expect(
      setReportStatus(
        db,
        { reportId: ID, status: "kept", handledBy: "@modo:matrix.test" },
        NOW,
      ),
    ).resolves.toBe("not-found");
  });
});
