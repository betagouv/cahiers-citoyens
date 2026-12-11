import { getDatabase } from "@/db/client";
import { botNoContent, handleBotRequest } from "@/lib/bot-api/bot-route";
import { parseRoomRequest } from "@/lib/bot-api/contract";
import { writeRoomRequest } from "@/lib/bot-api/room-store";

// L'assistant Tchap garde ici l'invitation qu'il a soumise à l'admin, puis la
// décision. 409 : un worker plus récent a pris la main, rien n'est écrit.
export async function PUT(request: Request) {
  return handleBotRequest(
    request,
    parseRoomRequest,
    async ({ epoch, value }) =>
      (await writeRoomRequest(getDatabase(), epoch, value)) === "written"
        ? botNoContent()
        : new Response(null, { status: 409 }),
  );
}
