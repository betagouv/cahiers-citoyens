import { inArray, sql } from "drizzle-orm";
import type { Database } from "../../db/client";
import { botState } from "../../db/schema";

const KEYS = {
  token: "sync.next_batch",
  deviceId: "crypto.device_id",
  store: "crypto.store",
} as const;

// La génération du worker qui a la main sur l'état : un entier en texte,
// augmenté à chaque démarrage.
const EPOCH_KEY = "worker.epoch";

// L'appareil de chiffrement de l'assistant : son identifiant Matrix et la
// copie de son stockage en base64, chiffrée par `BOT_CRYPTO_PASSPHRASE` que
// seule l'app de l'assistant détient. Ni la base ni le site ne peuvent la lire.
export interface DeviceSnapshot {
  deviceId: string;
  store: string;
}

// Le jeton `next_batch` d'un lot de `/sync` et l'appareil après ce lot, écrits
// par le worker de la génération `epoch`.
export interface CryptoState {
  epoch: number;
  token: string;
  device: DeviceSnapshot;
}

// `superseded` : une génération plus récente a pris la main, rien n'est écrit.
export type CryptoWriteResult = "written" | "superseded";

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

// Rend la nouvelle génération, 1 au tout premier démarrage.
export async function claimEpoch(db: Database): Promise<number> {
  const rows = await db
    .insert(botState)
    .values({ key: EPOCH_KEY, value: "1" })
    .onConflictDoUpdate({
      target: botState.key,
      set: {
        value: sql`(${botState.value}::bigint + 1)::text`,
        updatedAt: sql`now()`,
      },
    })
    .returning({ value: botState.value });
  return Number(rows[0]?.value);
}

// Une seule requête, donc une seule transaction : le jeton n'avance jamais
// sans les clés reçues dans le même lot. L'`update` verrouille la ligne de la
// génération : une prise de main concurrente attend la fin de l'écriture, ou
// l'écriture relit la génération après elle et ne touche à rien.
export async function writeCryptoState(
  db: Database,
  { epoch, token, device }: CryptoState,
): Promise<CryptoWriteResult> {
  const written = await db.execute(sql`
    with fence as (
      update ${botState} set updated_at = now()
      where ${botState.key} = ${EPOCH_KEY} and ${botState.value} = ${String(epoch)}
      returning 1
    )
    insert into ${botState} (key, value)
    select state.key, state.value
    from (values
      (${KEYS.token}, ${token}),
      (${KEYS.deviceId}, ${device.deviceId}),
      (${KEYS.store}, ${device.store})
    ) as state (key, value)
    where exists (select 1 from fence)
    on conflict (key) do update set value = excluded.value, updated_at = now()
    returning key`);
  return written.length > 0 ? "written" : "superseded";
}
