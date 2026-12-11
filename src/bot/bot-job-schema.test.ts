import { IDBFactory } from "fake-indexeddb";
import { beforeEach, expect, it, vi } from "vitest";
import { runBotJob } from "./bot-job";
import { ENV, matrixRuntime } from "./test-matrix-runtime";

const fake = await vi.hoisted(async () => {
  const { createFakePostgres } = await import("../test/fake-postgres");
  return createFakePostgres();
});
vi.mock("postgres", () => ({ default: fake.connect }));

beforeEach(() => {
  fake.reset();
  vi.stubGlobal("indexedDB", new IDBFactory());
});

// L'erreur du pilote `postgres` : un message et un code SQLSTATE.
function postgresError(code: string, message: string): Error {
  return Object.assign(new Error(message), { code });
}

it("attend que la migration du site crée ses tables, puis démarre", async () => {
  const runtime = matrixRuntime([]);
  fake.reply([]);
  fake.fail(postgresError("42P01", 'relation "bot_rooms" does not exist'));

  await expect(runBotJob(ENV, runtime)).resolves.toBe(0);

  expect(runtime.lines.slice(0, 2)).toEqual([
    { event: "bot.ask-unconfigured" },
    {
      event: "bot.waiting-for-schema",
      relation: "bot_rooms",
      retryInMs: 5_000,
    },
  ]);
  expect(runtime.sleep).toHaveBeenCalledWith(5_000, expect.any(AbortSignal));
  expect(runtime.lines).toContainEqual(
    expect.objectContaining({ event: "bot.started" }),
  );
  expect(runtime.api.map(({ path }) => path)).toContain(
    "/api/bot/crypto-state",
  );
});

it("échoue aussitôt sur une autre erreur de la base", async () => {
  const runtime = matrixRuntime([]);
  fake.fail(postgresError("42501", "permission denied for table bot_state"));

  await expect(runBotJob(ENV, runtime)).resolves.toBe(1);

  expect(runtime.lines.map(({ event }) => event)).toEqual([
    "bot.ask-unconfigured",
    "bot.failed",
  ]);
  expect(runtime.sleep).not.toHaveBeenCalled();
  expect(fake.ended).toBe(true);
});
