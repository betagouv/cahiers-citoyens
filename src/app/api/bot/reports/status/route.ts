import { getDatabase } from "@/db/client";
import { botJson, handleBotRequest } from "@/lib/bot-api/bot-route";
import { parseReportStatusChange } from "@/lib/bot-api/contract";
import { setReportStatus } from "@/lib/page-report/report-store";

// L'assistant Tchap inscrit ici la décision d'un modérateur sur un
// signalement : page masquée ou laissée en ligne.
export async function POST(request: Request) {
  return handleBotRequest(request, parseReportStatusChange, async (change) => {
    const handledAt = new Date();
    const result = await setReportStatus(getDatabase(), change, handledAt);
    return botJson(
      result === "updated"
        ? { result, handledAt: handledAt.toISOString() }
        : { result },
    );
  });
}
