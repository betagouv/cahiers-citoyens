import { beforeEach, describe, expect, it, vi } from "vitest";
import { createDatabase } from "../../db/client";
import { readCryptoState, writeCryptoState } from "./crypto-state-store";

const fake = await vi.hoisted(async () => {
  const { createFakePostgres } = await import("../../test/fake-postgres");
  return createFakePostgres();
});
vi.mock("postgres", () => ({ default: fake.connect }));

const db = createDatabase("postgres://test/app");

beforeEach(() => {
  fake.reset();
});

describe("readCryptoState", () => {
  it("relit le jeton et l'appareil", async () => {
    fake.reply([
      ["crypto.store", "c3RvY2s="],
      ["sync.next_batch", "s42"],
      ["crypto.device_id", "BOTDEVICE"],
    ]);

    await expect(readCryptoState(db)).resolves.toEqual({
      token: "s42",
      device: { deviceId: "BOTDEVICE", store: "c3RvY2s=" },
    });
    expect(fake.queries[0]).toEqual({
      sql: 'select "key", "value" from "bot_state" where "bot_state"."key" in ($1, $2, $3)',
      params: ["sync.next_batch", "crypto.device_id", "crypto.store"],
    });
  });

  it("relit seul un jeton gardé avant l'appareil", async () => {
    fake.reply([["sync.next_batch", "s42"]]);

    await expect(readCryptoState(db)).resolves.toEqual({
      token: "s42",
      device: undefined,
    });
  });

  it("ne trouve rien au premier démarrage", async () => {
    fake.reply([]);

    await expect(readCryptoState(db)).resolves.toEqual({
      token: undefined,
      device: undefined,
    });
  });
});

describe("writeCryptoState", () => {
  it("remplace le jeton et l'appareil dans une seule requête", async () => {
    await writeCryptoState(db, {
      token: "s43",
      device: { deviceId: "BOTDEVICE", store: "c3RvY2s=" },
    });

    expect(fake.queries).toEqual([
      {
        sql: 'insert into "bot_state" ("key", "value", "updated_at") values ($1, $2, default), ($3, $4, default), ($5, $6, default) on conflict ("key") do update set "value" = excluded.value, "updated_at" = now()',
        params: [
          "sync.next_batch",
          "s43",
          "crypto.device_id",
          "BOTDEVICE",
          "crypto.store",
          "c3RvY2s=",
        ],
      },
    ]);
  });
});
