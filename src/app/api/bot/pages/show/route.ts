import { getDatabase } from "@/db/client";
import { showPage } from "@/ingestion/page-visibility";
import { botJson, handleBotRequest } from "@/lib/bot-api/bot-route";
import { parsePageTarget } from "@/lib/bot-api/contract";

// L'assistant Tchap remet ici en ligne une page masquée.
export async function POST(request: Request) {
  return handleBotRequest(request, parsePageTarget, async (target) =>
    botJson({
      result: await showPage(getDatabase(), target.notebookId, target.page),
    }),
  );
}
