import { type SQL, sql } from "drizzle-orm";
import { botState } from "../../db/schema";

// La génération du worker qui a la main sur l'état : un entier en texte,
// augmenté à chaque démarrage.
export const EPOCH_KEY = "worker.epoch";

// `superseded` : une génération plus récente a pris la main, rien n'est écrit.
export type FencedWriteResult = "written" | "superseded";

// Rend une ligne si `epoch` a encore la main, aucune sinon. À placer en
// `with fence as (…)` devant une écriture conditionnée par
// `exists (select 1 from fence)`. L'`update` verrouille la ligne : une prise
// de main concurrente attend la fin de l'écriture, ou l'écriture relit la
// génération après elle et ne touche à rien.
export function epochFence(epoch: number): SQL {
  return sql`update ${botState} set updated_at = now()
      where ${botState.key} = ${EPOCH_KEY} and ${botState.value} = ${String(epoch)}
      returning 1`;
}
