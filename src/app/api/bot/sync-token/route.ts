import { writeSyncToken } from "@/lib/bot-api/sync-token-store";
import { getDatabase } from "@/db/client";
import { botNoContent, handleBotRequest } from "@/lib/bot-api/bot-route";
import { parseSyncToken } from "@/lib/bot-api/contract";

// L'assistant Tchap garde ici son jeton de synchronisation Matrix, qu'il relit
// au démarrage avec son accès en lecture seule.
export async function PUT(request: Request) {
  return handleBotRequest(request, parseSyncToken, async (token) => {
    await writeSyncToken(getDatabase(), token);
    return botNoContent();
  });
}
