import type { BotDeps } from "./bot-deps";
import type { BotDevice } from "./crypto-device";
import { type DecideContext, decide } from "./decide";
import { handleFollowUp } from "./handle-ask";
import { handleButton } from "./handle-button";
import { type PendingDelivery, handleDelivery } from "./handle-delivery";
import { handleMention } from "./handle-mention";
import type { SyncBatch } from "./matrix-sync";
import { checkPendingDeliveries } from "./pending-deliveries";
import { errorMessage } from "./respond";

export type BotSettings = Omit<DecideContext, "botUserId">;

const MIN_BACKOFF_MS = 5_000;
const MAX_BACKOFF_MS = 60_000;

// Un échec est journalisé sans faire échouer le cycle, qui ne doit pas rester
// bloqué sur une invitation : le salon se rejoint alors par une nouvelle invitation.
async function joinInvited(
  batch: SyncBatch,
  roomIds: ReadonlySet<string>,
  deps: BotDeps,
): Promise<void> {
  for (const roomId of batch.invitedRoomIds.filter((id) => roomIds.has(id))) {
    try {
      await deps.join(roomId);
    } catch (error) {
      deps.log({ event: "bot.join-failed", error: errorMessage(error) });
    }
  }
}

// L'assistant en marche : ses réglages, son compte et son appareil.
interface Session {
  context: DecideContext;
  device: BotDevice;
}

async function handleBatch(
  batch: SyncBatch,
  { context, device }: Session,
  pending: PendingDelivery[],
  deps: BotDeps,
): Promise<string> {
  // Avant les événements : les clés d'un salon arrivent par `to_device`.
  await device.receiveSync(batch.crypto);
  await joinInvited(batch, context.roomIds, deps);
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
      case "delivery":
        await handleDelivery(action, context.botUserId, pending, deps);
        break;
    }
  }
  // Le jeton n'avance qu'une fois le lot traité, et avec l'appareil tel qu'il
  // est après ce lot : un arrêt en cours de lot le fait rejouer, sans perdre
  // d'événement ni de clé.
  await deps.writeCryptoState({
    token: batch.nextBatch,
    device: await device.snapshot(),
  });
  return batch.nextBatch;
}

// Premier démarrage : on prend le jeton courant sans répondre à l'historique.
async function firstSync(session: Session, deps: BotDeps): Promise<string> {
  const batch = await deps.sync(undefined);
  return handleBatch({ ...batch, events: [] }, session, [], deps);
}

// Un instantané d'un autre appareil ne sert plus : on repart d'un stockage
// vide, avec le jeton de synchronisation.
async function startSession(
  settings: BotSettings,
  deps: BotDeps,
): Promise<{ session: Session; token: string | undefined }> {
  const identity = await deps.whoAmI();
  const saved = await deps.readCryptoState();
  const previous = saved.device?.deviceId;
  if (previous !== undefined && previous !== identity.deviceId) {
    deps.log({
      event: "bot.device-changed",
      previous,
      current: identity.deviceId,
    });
  }
  const store =
    previous === identity.deviceId ? saved.device?.store : undefined;
  const device = await deps.openDevice(identity, store);
  deps.log({
    event: "bot.started",
    user: identity.userId,
    device: identity.deviceId,
    identityKey: device.identityKey,
    restored: store !== undefined,
  });
  const context = { ...settings, botUserId: identity.userId };
  return { session: { context, device }, token: saved.token };
}

export async function runBot(
  settings: BotSettings,
  deps: BotDeps,
): Promise<void> {
  const { session, token: saved } = await startSession(settings, deps);
  let token = saved ?? (await firstSync(session, deps));
  let backoffMs = MIN_BACKOFF_MS;
  // Dépôts reçus dont le rapport est attendu, relus après chaque lot.
  const pending: PendingDelivery[] = [];
  while (!deps.shouldStop()) {
    try {
      token = await handleBatch(await deps.sync(token), session, pending, deps);
      await checkPendingDeliveries(pending, deps);
      backoffMs = MIN_BACKOFF_MS;
    } catch (error) {
      deps.log({ event: "bot.cycle-failed", error: errorMessage(error) });
      await deps.sleep(backoffMs);
      backoffMs = Math.min(backoffMs * 2, MAX_BACKOFF_MS);
    }
  }
}
