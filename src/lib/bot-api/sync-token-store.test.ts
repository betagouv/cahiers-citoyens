import { beforeEach, describe, expect, it, vi } from "vitest";
import { createDatabase } from "../../db/client";
import { readSyncToken, writeSyncToken } from "./sync-token-store";

const fake = await vi.hoisted(async () => {
  const { createFakePostgres } = await import("../../test/fake-postgres");
  return createFakePostgres();
});
vi.mock("postgres", () => ({ default: fake.connect }));

const db = createDatabase("postgres://test/app");

beforeEach(() => {
  fake.reset();
});

describe("readSyncToken", () => {
  it("lit le jeton de synchronisation", async () => {
    fake.reply([["s42"]]);

    await expect(readSyncToken(db)).resolves.toBe("s42");
    expect(fake.queries[0]).toEqual({
      sql: 'select "value" from "bot_state" where "bot_state"."key" = $1',
      params: ["sync.next_batch"],
    });
  });

  it("ne trouve rien au premier démarrage", async () => {
    fake.reply([]);

    await expect(readSyncToken(db)).resolves.toBeUndefined();
  });
});

describe("writeSyncToken", () => {
  it("remplace le jeton de synchronisation", async () => {
    await writeSyncToken(db, "s43");

    expect(fake.queries[0]).toEqual({
      sql: 'insert into "bot_state" ("key", "value", "updated_at") values ($1, $2, default) on conflict ("key") do update set "value" = $3, "updated_at" = now()',
      params: ["sync.next_batch", "s43", "s43"],
    });
  });
});
