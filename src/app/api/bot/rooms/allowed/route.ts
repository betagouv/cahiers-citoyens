import { getDatabase } from "@/db/client";
import { botNoContent, handleBotRequest } from "@/lib/bot-api/bot-route";
import { parseRoomRemoval, parseSealedRoom } from "@/lib/bot-api/contract";
import type { FencedWriteResult } from "@/lib/bot-api/epoch-fence";
import { deleteAllowedRoom, writeAllowedRoom } from "@/lib/bot-api/room-store";

function fenced(result: FencedWriteResult): Response {
  return result === "written"
    ? botNoContent()
    : new Response(null, { status: 409 });
}

// L'assistant Tchap inscrit ici un salon où il agit, scellé par lui : le site
// garde le sceau sans pouvoir en produire. 409 : un worker plus récent a pris
// la main (`/api/bot/epoch`), rien n'est écrit.
export async function PUT(request: Request) {
  return handleBotRequest(request, parseSealedRoom, async ({ epoch, value }) =>
    fenced(await writeAllowedRoom(getDatabase(), epoch, value)),
  );
}

// Un salon que l'assistant a quitté, ou dont il a été exclu.
export async function DELETE(request: Request) {
  return handleBotRequest(request, parseRoomRemoval, async ({ epoch, value }) =>
    fenced(await deleteAllowedRoom(getDatabase(), epoch, value)),
  );
}
