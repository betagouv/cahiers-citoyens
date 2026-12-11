import type { StartDeps } from "./bot-deps";

// Code Postgres d'une relation absente (`undefined_table`).
const UNDEFINED_TABLE = "42P01";
const MIN_WAIT_MS = 5_000;
const MAX_WAIT_MS = 60_000;

export type SchemaRead<T> =
  { status: "read"; value: T } | { status: "stopped" };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

// Le nom entre guillemets du message de Postgres, anglais ou français, pour
// le journal seulement : la décision se prend sur le code.
function relationName(message: unknown): string {
  const text = typeof message === "string" ? message : "";
  return /["«]\s*([^"»]+?)\s*["»]/.exec(text)?.[1] ?? text;
}

// La relation absente, si l'erreur du pilote `postgres` porte le code
// `42P01`, directement ou sous l'erreur de Drizzle (`cause`).
export function missingRelation(error: unknown): string | undefined {
  for (let current = error; isRecord(current); current = current.cause) {
    if (current.code === UNDEFINED_TABLE) return relationName(current.message);
  }
  return undefined;
}

// Au déploiement, le worker peut démarrer avant que la migration du site ait
// créé ses tables : il attend, de 5 à 60 s, plutôt que de sortir et d'être
// mis en pause par l'hébergeur. Toute autre erreur échoue aussitôt.
export async function waitForSchema<T>(
  read: () => Promise<T>,
  { sleep, log, shouldStop }: Pick<StartDeps, "sleep" | "log" | "shouldStop">,
): Promise<SchemaRead<T>> {
  let waitMs = MIN_WAIT_MS;
  for (;;) {
    try {
      return { status: "read", value: await read() };
    } catch (error) {
      const relation = missingRelation(error);
      if (relation === undefined) throw error;
      log({ event: "bot.waiting-for-schema", relation, retryInMs: waitMs });
      await sleep(waitMs);
      if (shouldStop()) return { status: "stopped" };
      waitMs = Math.min(waitMs * 2, MAX_WAIT_MS);
    }
  }
}
