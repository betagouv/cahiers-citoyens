import { eq, sql } from "drizzle-orm";
import type { Database } from "../../db/client";
import { botState } from "../../db/schema";

const SYNC_TOKEN_KEY = "sync.next_batch";

export async function readSyncToken(db: Database): Promise<string | undefined> {
  const [row] = await db
    .select({ value: botState.value })
    .from(botState)
    .where(eq(botState.key, SYNC_TOKEN_KEY));
  return row?.value;
}

export async function writeSyncToken(
  db: Database,
  token: string,
): Promise<void> {
  await db
    .insert(botState)
    .values({ key: SYNC_TOKEN_KEY, value: token })
    .onConflictDoUpdate({
      target: botState.key,
      set: { value: token, updatedAt: sql`now()` },
    });
}
