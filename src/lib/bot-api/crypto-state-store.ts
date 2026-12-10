import { inArray, sql } from "drizzle-orm";
import type { Database } from "../../db/client";
import { botState } from "../../db/schema";

const KEYS = {
  token: "sync.next_batch",
  deviceId: "crypto.device_id",
  store: "crypto.store",
} as const;

// L'appareil de chiffrement de l'assistant : son identifiant Matrix et la
// copie de son stockage en base64, chiffrée par `BOT_CRYPTO_PASSPHRASE` que
// seule l'app de l'assistant détient. Ni la base ni le site ne peuvent la lire.
export interface DeviceSnapshot {
  deviceId: string;
  store: string;
}

// Le jeton `next_batch` d'un lot de `/sync` et l'appareil après ce lot.
export interface CryptoState {
  token: string;
  device: DeviceSnapshot;
}

// Au premier démarrage, rien. Un jeton gardé avant l'appareil se relit seul.
export interface SavedCryptoState {
  token: string | undefined;
  device: DeviceSnapshot | undefined;
}

export async function readCryptoState(db: Database): Promise<SavedCryptoState> {
  const rows = await db
    .select({ key: botState.key, value: botState.value })
    .from(botState)
    .where(inArray(botState.key, Object.values(KEYS)));
  function read(key: string): string | undefined {
    return rows.find((row) => row.key === key)?.value;
  }
  const deviceId = read(KEYS.deviceId);
  const store = read(KEYS.store);
  return {
    token: read(KEYS.token),
    device:
      deviceId === undefined || store === undefined
        ? undefined
        : { deviceId, store },
  };
}

// Une seule requête, donc une seule transaction : le jeton n'avance jamais
// sans les clés reçues dans le même lot.
export async function writeCryptoState(
  db: Database,
  { token, device }: CryptoState,
): Promise<void> {
  await db
    .insert(botState)
    .values([
      { key: KEYS.token, value: token },
      { key: KEYS.deviceId, value: device.deviceId },
      { key: KEYS.store, value: device.store },
    ])
    .onConflictDoUpdate({
      target: botState.key,
      set: { value: sql`excluded.value`, updatedAt: sql`now()` },
    });
}
