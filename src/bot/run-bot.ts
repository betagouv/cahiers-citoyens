import { openAdminRooms } from "./admin-room";
import type { BotDeps, StartDeps } from "./bot-deps";
import type { BotDevice } from "./crypto-device";
import { type DecideContext, decide } from "./decide";
import { handleFollowUp } from "./handle-ask";
import { handleButton } from "./handle-button";
import { type PendingDelivery, handleDelivery } from "./handle-delivery";
import {
  type RoomSession,
  handleInvites,
  handleLeaves,
} from "./handle-invites";
import { handleMention } from "./handle-mention";
import { handleRoomDecision } from "./handle-room-decision";
import type { SyncBatch } from "./matrix-sync";
import { checkPendingDeliveries } from "./pending-deliveries";
import { errorMessage } from "./respond";
import { migrateEnvRooms, openRoomRegistry } from "./room-registry";
import type { RoomSeal } from "./room-seal";
import { waitForSchema } from "./wait-for-schema";
import type { SavedRooms } from "../lib/bot-api/room-request";
import type { FencedWriteResult } from "../lib/bot-api/epoch-fence";

export interface BotSettings {
  // Salons de l'ancienne variable, à reprendre en base au démarrage.
  envRoomIds: ReadonlySet<string>;
  moderatorIds: ReadonlySet<string>;
  adminIds: ReadonlySet<string>;
  seal: RoomSeal;
}

const MIN_BACKOFF_MS = 5_000;
const MAX_BACKOFF_MS = 60_000;
const SUPERSEDED_IDLE_MS = 5_000;

// L'assistant en marche : ses réglages, son compte, sa génération, son
// appareil, les lectures qui passent par lui et ses salons.
interface Session {
  context: DecideContext;
  epoch: number;
  device: BotDevice;
  deps: BotDeps;
  rooms: RoomSession;
}

async function handleBatch(
  batch: SyncBatch,
  { context, epoch, device, deps, rooms }: Session,
  pending: PendingDelivery[],
): Promise<FencedWriteResult> {
  await handleInvites(batch.invites, batch.nextBatch, rooms, deps);
  await handleLeaves(batch.leftRoomIds, rooms);
  for (const event of batch.events) {
    const action = decide(event, context);
    switch (action.kind) {
      case "ignore":
        break;
      case "reply":
      case "command":
      case "ask":
        await handleMention(action, context.botUserId, deps);
        break;
      case "follow-up":
        await handleFollowUp(action, context.botUserId, deps);
        break;
      case "button":
        await handleButton(action, context.botUserId, deps);
        break;
      case "room-decision":
        await handleRoomDecision(action, context.botUserId, rooms, deps);
        break;
      case "delivery":
        await handleDelivery(action, context.botUserId, pending, deps);
        break;
    }
  }
  // Le jeton n'avance qu'une fois le lot traité, et avec l'appareil tel qu'il
  // est après ce lot, clés reçues et sessions ouvertes pour chiffrer
  // comprises : un arrêt en cours de lot le fait rejouer, sans perdre
  // d'événement ni de clé.
  return saveState({ epoch, device, deps }, batch.nextBatch);
}

async function saveState(
  { epoch, device, deps }: Pick<Session, "epoch" | "device" | "deps">,
  token: string,
): Promise<FencedWriteResult> {
  return deps.writeCryptoState({
    epoch,
    token,
    device: await device.snapshot(),
  });
}

// Un rapport de dépôt posté dans un salon chiffré fait avancer les sessions
// de l'appareil hors de tout lot : l'état se garde aussitôt, au même jeton.
async function checkDeliveries(
  session: Session,
  pending: PendingDelivery[],
  token: string,
): Promise<FencedWriteResult> {
  if (pending.length === 0) return "written";
  await checkPendingDeliveries(pending, session.deps);
  return saveState(session, token);
}

async function openRooms(
  { envRoomIds, adminIds, seal }: BotSettings,
  saved: SavedRooms,
  start: StartDeps,
  epoch: number,
  botUserId: string,
): Promise<RoomSession> {
  const rooms = openRoomRegistry(saved, { ...start, epoch, seal });
  await migrateEnvRooms(rooms, envRoomIds);
  const adminRooms = await openAdminRooms(botUserId, adminIds, start);
  return { rooms, adminIds, adminRooms };
}

// La génération est prise avant de relire l'état et les salons : toute
// écriture d'un worker précédent est alors soit déjà visible, soit refusée.
async function startSession(
  settings: BotSettings,
  start: StartDeps,
): Promise<{ session: Session; token: string | undefined } | "stopped"> {
  const identity = await start.whoAmI();
  const epoch = await start.claimEpoch();
  const read = await waitForSchema(
    async () => ({
      saved: await start.readCryptoState(),
      savedRooms: await start.readRooms(),
    }),
    start,
  );
  if (read.status === "stopped") return "stopped";
  const { saved, savedRooms } = read.value;
  const previous = saved.device?.deviceId;
  if (previous !== undefined && previous !== identity.deviceId) {
    start.log({
      event: "bot.device-changed",
      previous,
      current: identity.deviceId,
    });
  }
  // Un instantané d'un autre appareil ne sert plus : on repart d'un stockage
  // vide, avec le jeton de synchronisation.
  const store =
    previous === identity.deviceId ? saved.device?.store : undefined;
  const { device, reads, writes } = await start.openDevice(identity, store);
  start.log({
    event: "bot.started",
    user: identity.userId,
    device: identity.deviceId,
    identityKey: device.identityKey,
    restored: store !== undefined,
    epoch,
  });
  const { sync, fetchEvent, fetchThread, fetchRecent } = reads;
  const { send, react } = writes;
  const matrix = { sync, fetchEvent, fetchThread, fetchRecent, send, react };
  const deps = { ...start, ...matrix };
  const rooms = await openRooms(
    settings,
    savedRooms,
    start,
    epoch,
    identity.userId,
  );
  const context = {
    botUserId: identity.userId,
    roomIds: rooms.rooms.allowed,
    moderatorIds: settings.moderatorIds,
    adminIds: settings.adminIds,
    adminRoomIds: rooms.adminRooms.ids,
  };
  return {
    session: { context, epoch, device, deps, rooms },
    token: saved.token,
  };
}

type Resumed = { result: "written"; token: string } | { result: "superseded" };

// Premier démarrage : on prend le jeton courant sans répondre à l'historique.
async function firstSync(session: Session): Promise<Resumed> {
  const batch = await session.deps.sync(undefined);
  const result = await handleBatch({ ...batch, events: [] }, session, []);
  return result === "written" ? { result, token: batch.nextBatch } : { result };
}

// Jusqu'au signal d'arrêt, ou jusqu'à ce qu'un worker plus récent prenne la
// main.
async function syncLoop(
  session: Session,
  token: string,
): Promise<"stopped" | "superseded"> {
  const { deps } = session;
  let backoffMs = MIN_BACKOFF_MS;
  // Dépôts reçus dont le rapport est attendu, relus après chaque lot.
  const pending: PendingDelivery[] = [];
  while (!deps.shouldStop()) {
    try {
      const batch = await deps.sync(token);
      if ((await handleBatch(batch, session, pending)) === "superseded") {
        return "superseded";
      }
      token = batch.nextBatch;
      if ((await checkDeliveries(session, pending, token)) === "superseded") {
        return "superseded";
      }
      backoffMs = MIN_BACKOFF_MS;
    } catch (error) {
      deps.log({ event: "bot.cycle-failed", error: errorMessage(error) });
      await deps.sleep(backoffMs);
      backoffMs = Math.min(backoffMs * 2, MAX_BACKOFF_MS);
    }
  }
  return "stopped";
}

export async function runBot(
  settings: BotSettings,
  start: StartDeps,
): Promise<void> {
  const started = await startSession(settings, start);
  if (started === "stopped") return;
  const { session, token } = started;
  const resumed: Resumed =
    token === undefined
      ? await firstSync(session)
      : { result: "written", token };
  const end =
    resumed.result === "written"
      ? await syncLoop(session, resumed.token)
      : resumed.result;
  if (end === "stopped") return;
  // Remplacé, le worker ne lit ni n'écrit plus rien, et attend le signal
  // d'arrêt : un processus qui sortirait seul serait relancé par l'hébergeur
  // et reprendrait la main au worker qui vient de la prendre.
  const { deps, epoch } = session;
  deps.log({ event: "bot.superseded", epoch });
  while (!deps.shouldStop()) await deps.sleep(SUPERSEDED_IDLE_MS);
}
