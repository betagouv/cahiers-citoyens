import { getDatabase } from "@/db/client";
import { hidePage } from "@/ingestion/page-visibility";
import { botJson, handleBotRequest } from "@/lib/bot-api/bot-route";
import { parsePageTarget } from "@/lib/bot-api/contract";

// L'assistant Tchap masque ici une page signalée, au clic d'un modérateur.
export async function POST(request: Request) {
  return handleBotRequest(request, parsePageTarget, async (target) =>
    botJson({
      result: await hidePage(
        getDatabase(),
        target.notebookId,
        target.page,
        new Date(),
      ),
    }),
  );
}
