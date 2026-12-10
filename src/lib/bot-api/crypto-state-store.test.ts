import { beforeEach, describe, expect, it, vi } from "vitest";
import { createDatabase } from "../../db/client";
import {
  claimEpoch,
  readCryptoState,
  writeCryptoState,
} from "./crypto-state-store";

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

describe("claimEpoch", () => {
  it("prend la génération suivante, ou la première, en une requête", async () => {
    fake.reply([["4"]]);

    await expect(claimEpoch(db)).resolves.toBe(4);
    expect(fake.queries).toEqual([
      {
        sql: 'insert into "bot_state" ("key", "value", "updated_at") values ($1, $2, default) on conflict ("key") do update set "value" = ("bot_state"."value"::bigint + 1)::text, "updated_at" = now() returning "value"',
        params: ["worker.epoch", "1"],
      },
    ]);
  });
});

const STATE = {
  epoch: 4,
  token: "s43",
  device: { deviceId: "BOTDEVICE", store: "c3RvY2s=" },
};

// Les espaces de la requête ne comptent pas.
function compact(sql: string): string {
  return sql.replace(/\s+/g, " ").trim();
}

describe("writeCryptoState", () => {
  it("remplace le jeton et l'appareil dans une seule requête, sous la génération qui a la main", async () => {
    fake.reply([
      { key: "sync.next_batch" },
      { key: "crypto.device_id" },
      { key: "crypto.store" },
    ]);

    await expect(writeCryptoState(db, STATE)).resolves.toBe("written");
    expect(fake.queries).toHaveLength(1);
    expect(compact(fake.queries[0].sql)).toBe(
      'with fence as ( update "bot_state" set updated_at = now() where "bot_state"."key" = $1 and "bot_state"."value" = $2 returning 1 ) insert into "bot_state" (key, value) select state.key, state.value from (values ($3, $4), ($5, $6), ($7, $8) ) as state (key, value) where exists (select 1 from fence) on conflict (key) do update set value = excluded.value, updated_at = now() returning key',
    );
    expect(fake.queries[0].params).toEqual([
      "worker.epoch",
      "4",
      "sync.next_batch",
      "s43",
      "crypto.device_id",
      "BOTDEVICE",
      "crypto.store",
      "c3RvY2s=",
    ]);
  });

  it("n'écrit rien sous une génération dépassée", async () => {
    fake.reply([]);

    await expect(writeCryptoState(db, STATE)).resolves.toBe("superseded");
  });
});
