import { vi } from "vitest";
import type { FetchedEvent } from "../lib/tchap-account";
import type { BotDeps } from "./bot-deps";
import type { SyncBatch } from "./matrix-sync";

export const BOT = "@bot:matrix.test";
export const ROOM = "!equipe:matrix.test";
export const NOW = new Date("2026-12-09T10:00:00Z");

export function batch(
  nextBatch: string,
  overrides: Partial<SyncBatch> = {},
): SyncBatch {
  return { nextBatch, events: [], invitedRoomIds: [], ...overrides };
}

// Un faux environnement qui trace chaque appel, rejoue les lots de `/sync`
// dans l'ordre, puis s'arrête quand il n'en reste plus. `events` tient lieu
// des événements que le serveur renvoie à la relecture.
export function fakeDeps(
  token: string | undefined,
  syncs: (SyncBatch | Error)[],
  events: Record<string, FetchedEvent> = {},
): BotDeps & { trace: unknown[] } {
  const trace: unknown[] = [];
  return {
    trace,
    whoAmI: async () => BOT,
    sync: vi.fn(async (since: string | undefined) => {
      trace.push(["sync", since]);
      // `shouldStop` arrête la boucle avant que la liste soit vide.
      const [next] = syncs.splice(0, 1);
      if (next instanceof Error) throw next;
      return next;
    }),
    join: vi.fn(async (roomId: string) => {
      trace.push(["join", roomId]);
    }),
    react: vi.fn(async (roomId, eventId, key, txnId) => {
      trace.push(["react", roomId, eventId, key, txnId]);
    }),
    typing: vi.fn(async (roomId: string, userId: string, on: boolean) => {
      trace.push(["typing", roomId, userId, on]);
    }),
    send: vi.fn(async (roomId, content, txnId) => {
      trace.push(["send", roomId, content, txnId]);
    }),
    fetchEvent: vi.fn(async (roomId: string, eventId: string) => {
      trace.push(["fetch", roomId, eventId]);
      const event = events[eventId];
      if (event === undefined) throw new Error("Tchap en 404");
      return event;
    }),
    hidePage: vi.fn<BotDeps["hidePage"]>(async (notebookId, page) => {
      trace.push(["hide", notebookId, page]);
      return "hidden";
    }),
    showPage: vi.fn<BotDeps["showPage"]>(async (notebookId, page) => {
      trace.push(["show", notebookId, page]);
      return "shown";
    }),
    readSyncToken: async () => token,
    writeSyncToken: vi.fn(async (value: string) => {
      trace.push(["token", value]);
    }),
    recordAudit: vi.fn(async (row) => {
      trace.push(["audit", row]);
    }),
    now: () => NOW,
    sleep: vi.fn(async (ms: number) => {
      trace.push(["sleep", ms]);
    }),
    log: vi.fn((line) => {
      trace.push(["log", line]);
    }),
    shouldStop: () => syncs.length === 0,
  };
}
