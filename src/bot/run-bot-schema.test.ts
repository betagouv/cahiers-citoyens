import { expect, it, vi } from "vitest";
import { runBot } from "./run-bot";
import { SETTINGS, fakeDeps } from "./test-bot-deps";

it("arrêté pendant qu'il attend les tables du site, ne démarre pas", async () => {
  // Aucun lot : le signal d'arrêt est déjà levé.
  const deps = fakeDeps("s1", []);
  deps.readRooms = vi.fn(() =>
    Promise.reject(
      Object.assign(new Error('relation "bot_rooms" does not exist'), {
        code: "42P01",
      }),
    ),
  );

  await runBot(SETTINGS, deps);

  expect(deps.trace).toEqual([
    [
      "log",
      {
        event: "bot.waiting-for-schema",
        relation: "bot_rooms",
        retryInMs: 5_000,
      },
    ],
    ["sleep", 5_000],
  ]);
  expect(deps.openDevice).not.toHaveBeenCalled();
});
