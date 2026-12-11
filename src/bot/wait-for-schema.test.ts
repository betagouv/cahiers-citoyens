import { DrizzleQueryError } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import type { BotEvent } from "./bot-deps";
import { missingRelation, waitForSchema } from "./wait-for-schema";

// L'erreur du pilote `postgres` : un message et un code SQLSTATE.
function postgresError(code: string, message: string): Error {
  return Object.assign(new Error(message), { code });
}

const MISSING = postgresError("42P01", 'relation "bot_rooms" does not exist');

describe("missingRelation", () => {
  it.each<[string, unknown, string | undefined]>([
    ["l'erreur du pilote", MISSING, "bot_rooms"],
    [
      "l'erreur de Drizzle, qui la porte en cause",
      new DrizzleQueryError("select …", [], MISSING),
      "bot_rooms",
    ],
    [
      "un message en français",
      postgresError("42P01", "la relation « bot_state » n'existe pas"),
      "bot_state",
    ],
    [
      "un message sans nom entre guillemets",
      postgresError("42P01", "relation absente"),
      "relation absente",
    ],
    [
      "une erreur sans message",
      Object.assign(Object.create(null), { code: "42P01" }),
      "",
    ],
    [
      "un droit refusé",
      postgresError("42501", 'permission denied for table "bot_rooms"'),
      undefined,
    ],
    ["une erreur réseau", new Error("ECONNREFUSED"), undefined],
    ["une valeur qui n'est pas une erreur", "42P01", undefined],
  ])("lit %s", (_, error, expected) => {
    expect(missingRelation(error)).toBe(expected);
  });
});

function setUp(stopAfter = Infinity) {
  const lines: BotEvent[] = [];
  const sleep = vi.fn<(ms: number) => Promise<void>>(async () => {});
  return {
    lines,
    sleep,
    deps: {
      sleep,
      log: (line: BotEvent) => lines.push(line),
      shouldStop: () => sleep.mock.calls.length >= stopAfter,
    },
  };
}

describe("waitForSchema", () => {
  it("attend les tables, de 5 à 60 s, puis lit", async () => {
    const { lines, sleep, deps } = setUp();
    const read = vi.fn<() => Promise<string>>();
    for (let i = 0; i < 6; i++) read.mockRejectedValueOnce(MISSING);
    read.mockResolvedValue("état");

    await expect(waitForSchema(read, deps)).resolves.toEqual({
      status: "read",
      value: "état",
    });

    const waits = [5_000, 10_000, 20_000, 40_000, 60_000, 60_000];
    expect(sleep.mock.calls.map(([ms]) => ms)).toEqual(waits);
    expect(lines).toEqual(
      waits.map((retryInMs) => ({
        event: "bot.waiting-for-schema",
        relation: "bot_rooms",
        retryInMs,
      })),
    );
  });

  it("lit sans attendre quand les tables existent", async () => {
    const { lines, sleep, deps } = setUp();

    await expect(waitForSchema(async () => 1, deps)).resolves.toEqual({
      status: "read",
      value: 1,
    });
    expect(sleep).not.toHaveBeenCalled();
    expect(lines).toEqual([]);
  });

  it("échoue aussitôt sur toute autre erreur", async () => {
    const { lines, sleep, deps } = setUp();
    const denied = postgresError("42501", "permission denied");

    await expect(
      waitForSchema(() => Promise.reject(denied), deps),
    ).rejects.toBe(denied);
    expect(sleep).not.toHaveBeenCalled();
    expect(lines).toEqual([]);
  });

  it("s'arrête au signal d'arrêt pendant l'attente", async () => {
    const { sleep, deps } = setUp(2);
    const read = vi.fn(() => Promise.reject(MISSING));

    await expect(waitForSchema(read, deps)).resolves.toEqual({
      status: "stopped",
    });
    expect(sleep).toHaveBeenCalledTimes(2);
    expect(read).toHaveBeenCalledTimes(2);
  });
});
