import { recordAudit } from "@/lib/bot-api/audit-store";
import { getDatabase } from "@/db/client";
import { botNoContent, handleBotRequest } from "@/lib/bot-api/bot-route";
import { parseAuditRow } from "@/lib/bot-api/contract";

// L'assistant Tchap inscrit ici chaque réponse et chaque action dans `bot_audit`.
export async function POST(request: Request) {
  return handleBotRequest(request, parseAuditRow, async (row) => {
    await recordAudit(getDatabase(), row);
    return botNoContent();
  });
}
