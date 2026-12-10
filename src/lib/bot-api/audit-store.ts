import type { Database } from "../../db/client";
import { botAudit } from "../../db/schema";

export interface AuditRow {
  matrixUser: string;
  room: string;
  tool: string;
  params: Record<string, string>;
  outcome: string;
  confirmedBy?: string;
}

export async function recordAudit(db: Database, row: AuditRow): Promise<void> {
  await db.insert(botAudit).values(row);
}
