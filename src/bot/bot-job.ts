import { setTimeout } from "node:timers/promises";
import { type Database, createDatabase } from "../db/client";
import { parseDatabaseUrl } from "../ingestion/database-url";
import { type Fetch, putRoomEvent } from "../lib/tchap";
import {
  fetchEvent,
  fetchRecent,
  fetchThread,
  joinRoom,
  leaveRoom,
  setTyping,
  whoAmI,
} from "../lib/tchap-account";
import {
  createDirectRoom,
  fetchDirectRooms,
  saveDirectRooms,
} from "../lib/tchap-direct";
import { downloadTchapMedia } from "../lib/tchap-media";
import {
  fetchJoinedMemberCount,
  fetchRoomMembers,
  fetchStateContent,
} from "../lib/tchap-room";
import { fetchDisplayName } from "../lib/tchap-profile";
import { createBotAsk } from "./agent/bot-ask";
import { type BotApi, createBotApi } from "./bot-api";
import { type BotConfig, type BotVariable, parseBotConfig } from "./bot-config";
import { readCryptoState } from "../lib/bot-api/crypto-state-store";
import { readRooms } from "../lib/bot-api/room-store";
import { sendKeysRequest } from "../lib/tchap-keys";
import type { BotEvent, MatrixReads, StartDeps } from "./bot-deps";
import { type BotDevice, openBotDevice } from "./crypto-device";
import { fetchDeliveryReport, uploadDelivery } from "./delivery-transfer";
import { syncOnce } from "./matrix-sync";
import { roomWrites } from "./room-writes";
import { createRoomSeal } from "./room-seal";
import { runBot } from "./run-bot";
import { cacheDisplayNames } from "./sender-name";
import { MAX_HISTORY_TURNS } from "./thread-history";

export type BotLogLine =
  | BotEvent
  | { event: "bot.unconfigured"; missing: readonly BotVariable[] }
  | { event: "bot.failed"; error: string };

export interface BotRuntime {
  fetch: Fetch;
  log(line: BotLogLine): void;
  // Appelé au signal d'arrêt : le cycle en cours se termine, puis le bot s'arrête.
  onStop(listener: () => void): void;
  // Rend la main au délai écoulé, ou dès que `signal` est levé.
  sleep(ms: number, signal: AbortSignal): Promise<void>;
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
    // Interrompu, le délai rejette une `AbortError` : l'arrêt n'est pas une
    // erreur.
    sleep: (ms, signal) =>
      setTimeout(ms, undefined, { signal }).catch(() => undefined),
  };
}

// Les lectures d'événements passent par l'appareil, qui les déchiffre.
function matrixReads(
  tchap: BotConfig["tchap"],
  device: BotDevice,
  fetch: Fetch,
): MatrixReads {
  return {
    sync: (since) =>
      syncOnce(tchap, since, device, { fetch, timeoutMs: LONG_POLL_MS }),
    fetchEvent: (roomId, eventId) =>
      fetchEvent(tchap, roomId, eventId, device, { fetch }),
    fetchThread: (roomId, rootId) =>
      fetchThread(tchap, roomId, rootId, MAX_HISTORY_TURNS, device, { fetch }),
    fetchRecent: (roomId) =>
      fetchRecent(tchap, roomId, MAX_HISTORY_TURNS, device, { fetch }),
  };
}

// Lectures sur la base en lecture seule, écritures par l'API du site,
// questions par Albert, dépôts par les URL signées que donne le site.
function botDeps(
  { tchap, ask, cryptoPassphrase }: BotConfig,
  db: Database,
  api: BotApi,
  { fetch, log, sleep }: BotRuntime,
  stopped: AbortSignal,
): StartDeps {
  return {
    whoAmI: () => whoAmI(tchap, { fetch }),
    async openDevice(identity, store) {
      const device = await openBotDevice(identity, cryptoPassphrase, store, {
        sendKeysRequest: (request) =>
          sendKeysRequest(tchap, request, { fetch }),
        fetchStateContent: (roomId, eventType) =>
          fetchStateContent(tchap, roomId, eventType, { fetch }),
        fetchMembers: (roomId) => fetchRoomMembers(tchap, roomId, { fetch }),
        log,
      });
      return {
        device,
        reads: matrixReads(tchap, device, fetch),
        writes: roomWrites(device, (roomId, eventType, content, txnId) =>
          putRoomEvent(tchap, roomId, eventType, content, { fetch, txnId }),
        ),
      };
    },
    join: (roomId) => joinRoom(tchap, roomId, { fetch }),
    leave: (roomId) => leaveRoom(tchap, roomId, { fetch }),
    memberCount: (roomId) => fetchJoinedMemberCount(tchap, roomId, { fetch }),
    members: (roomId) => fetchRoomMembers(tchap, roomId, { fetch }),
    stateContent: (roomId, eventType) =>
      fetchStateContent(tchap, roomId, eventType, { fetch }),
    directRooms: (userId) => fetchDirectRooms(tchap, userId, { fetch }),
    saveDirectRooms: (userId, rooms) =>
      saveDirectRooms(tchap, userId, rooms, { fetch }),
    createDirectRoom: (inviteeId) =>
      createDirectRoom(tchap, inviteeId, { fetch }),
    typing: (roomId, userId, on) =>
      setTyping(tchap, roomId, userId, on, { fetch }),
    displayName: cacheDisplayNames((userId) =>
      fetchDisplayName(tchap, userId, { fetch }),
    ),
    ...api,
    downloadMedia: (mxcUrl) => downloadTchapMedia(tchap, mxcUrl, { fetch }),
    uploadDelivery: (uploadUrl, bytes) =>
      uploadDelivery(uploadUrl, bytes, { fetch }),
    fetchDeliveryReport: (reportUrl) =>
      fetchDeliveryReport(reportUrl, { fetch }),
    now: () => Date.now(),
    ask: createBotAsk(ask, db.$client, fetch, log),
    answersAnalytics: ask?.analytics !== undefined,
    readCryptoState: () => readCryptoState(db),
    readRooms: () => readRooms(db),
    // Le signal d'arrêt écourte une attente : jusqu'à 60 s entre deux essais.
    sleep: (ms) => sleep(ms, stopped),
    log,
    shouldStop: () => stopped.aborted,
  };
}

async function runWithDatabase(
  config: BotConfig,
  runtime: BotRuntime,
): Promise<number> {
  const url = parseDatabaseUrl(
    config.readonlyDatabaseUrl,
    "DATABASE_READONLY_URL",
  );
  const api = createBotApi(config.api, { fetch: runtime.fetch });
  const db = createDatabase(url);
  const stop = new AbortController();
  runtime.onStop(() => {
    stop.abort();
  });
  try {
    await runBot(
      {
        envRoomIds: config.envRoomIds,
        moderatorIds: config.moderatorIds,
        adminIds: config.adminIds,
        seal: createRoomSeal(config.cryptoPassphrase),
      },
      botDeps(config, db, api, runtime, stop.signal),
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
  const parsed = parseBotConfig(env);
  if ("missing" in parsed) {
    runtime.log({ event: "bot.unconfigured", missing: parsed.missing });
    return 1;
  }
  try {
    return await runWithDatabase(parsed.config, runtime);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    runtime.log({ event: "bot.failed", error: message });
    return 1;
  }
}
