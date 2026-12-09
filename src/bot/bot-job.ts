import { setTimeout } from "node:timers/promises";
import { type Database, createDatabase } from "../db/client";
import { parseDatabaseUrl } from "../ingestion/database-url";
import { hidePage, showPage } from "../ingestion/page-visibility";
import { type Fetch, sendTchapMessage } from "../lib/tchap";
import {
  fetchEvent,
  joinRoom,
  reactTo,
  setTyping,
  whoAmI,
} from "../lib/tchap-account";
import { recordAudit } from "./bot-audit";
import { type BotConfig, parseBotConfig } from "./bot-config";
import { readSyncToken, writeSyncToken } from "./bot-state";
import type { BotDeps, BotEvent } from "./bot-deps";
import { syncOnce } from "./matrix-sync";
import { runBot } from "./run-bot";

export type BotLogLine =
  | BotEvent
  | { event: "bot.unconfigured" }
  | { event: "bot.failed"; error: string };

export interface BotRuntime {
  fetch: Fetch;
  log(line: BotLogLine): void;
  // Appelé au signal d'arrêt : le cycle en cours se termine, puis le bot s'arrête.
  onStop(listener: () => void): void;
  sleep(ms: number): Promise<void>;
}

const LONG_POLL_MS = 30_000;

export function nodeRuntime(): BotRuntime {
  return {
    fetch,
    log: (line) => console.error(JSON.stringify(line)),
    onStop(listener) {
      process.once("SIGTERM", listener);
      process.once("SIGINT", listener);
    },
    sleep: (ms) => setTimeout(ms),
  };
}

function botDeps(
  { tchap }: BotConfig,
  db: Database,
  { fetch, log, sleep }: BotRuntime,
  shouldStop: () => boolean,
): BotDeps {
  return {
    whoAmI: () => whoAmI(tchap, { fetch }),
    sync: (since) => syncOnce(tchap, since, { fetch, timeoutMs: LONG_POLL_MS }),
    join: (roomId) => joinRoom(tchap, roomId, { fetch }),
    react: (roomId, eventId, key, txnId) =>
      reactTo(tchap, roomId, eventId, key, { fetch, txnId }),
    typing: (roomId, userId, on) =>
      setTyping(tchap, roomId, userId, on, { fetch }),
    send: (roomId, content, txnId) =>
      sendTchapMessage({ ...tchap, roomId }, content, { fetch, txnId }),
    fetchEvent: (roomId, eventId) =>
      fetchEvent(tchap, roomId, eventId, { fetch }),
    hidePage: (notebookId, page) => hidePage(db, notebookId, page, new Date()),
    showPage: (notebookId, page) => showPage(db, notebookId, page),
    readSyncToken: () => readSyncToken(db),
    writeSyncToken: (token) => writeSyncToken(db, token),
    recordAudit: (row) => recordAudit(db, row),
    now: () => new Date(),
    sleep,
    log,
    shouldStop,
  };
}

async function runWithDatabase(
  config: BotConfig,
  url: string,
  runtime: BotRuntime,
): Promise<number> {
  const db = createDatabase(url);
  let stopping = false;
  runtime.onStop(() => {
    stopping = true;
  });
  try {
    await runBot(
      { roomIds: config.roomIds, moderatorIds: config.moderatorIds },
      botDeps(config, db, runtime, () => stopping),
    );
    return 0;
  } finally {
    await db.$client.end();
  }
}

// L'assistant Tchap tel que le lance le `worker` (`dist/jobs/tchap-bot.mjs`).
// Renvoie le code de sortie.
export async function runBotJob(
  env: Record<string, string | undefined>,
  runtime: BotRuntime,
): Promise<number> {
  const config = parseBotConfig(env);
  if (!config) {
    runtime.log({ event: "bot.unconfigured" });
    return 1;
  }
  try {
    return await runWithDatabase(
      config,
      parseDatabaseUrl(env.DATABASE_URL),
      runtime,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    runtime.log({ event: "bot.failed", error: message });
    return 1;
  }
}
