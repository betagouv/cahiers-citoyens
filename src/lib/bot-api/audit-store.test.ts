import { beforeEach, describe, expect, it, vi } from "vitest";
import { createDatabase } from "../../db/client";
import { recordAudit } from "./audit-store";

const fake = await vi.hoisted(async () => {
  const { createFakePostgres } = await import("../../test/fake-postgres");
  return createFakePostgres();
});
vi.mock("postgres", () => ({ default: fake.connect }));

const db = createDatabase("postgres://test/app");

beforeEach(() => {
  fake.reset();
});

describe("recordAudit", () => {
  it("inscrit la demande, sans texte de message", async () => {
    await recordAudit(db, {
      matrixUser: "@alice:matrix.test",
      room: "!equipe:matrix.test",
      tool: "mention",
      params: { eventId: "$question" },
      outcome: "replied",
    });

    expect(fake.queries[0]).toEqual({
      sql: 'insert into "bot_audit" ("id", "at", "matrix_user", "room", "tool", "params", "outcome", "confirmed_by") values (default, default, $1, $2, $3, $4, $5, default)',
      params: [
        "@alice:matrix.test",
        "!equipe:matrix.test",
        "mention",
        '{"eventId":"$question"}',
        "replied",
      ],
    });
  });
});
