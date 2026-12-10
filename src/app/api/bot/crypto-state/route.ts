import { writeCryptoState } from "@/lib/bot-api/crypto-state-store";
import { getDatabase } from "@/db/client";
import { botNoContent, handleBotRequest } from "@/lib/bot-api/bot-route";
import { parseCryptoState } from "@/lib/bot-api/contract";

// L'assistant Tchap garde ici, après chaque lot de `/sync`, son jeton de
// synchronisation et l'instantané chiffré de son appareil, qu'il relit au
// démarrage avec son accès en lecture seule. 409 : un worker plus récent a
// pris la main (`/api/bot/epoch`), rien n'est écrit.
export async function PUT(request: Request) {
  return handleBotRequest(request, parseCryptoState, async (state) => {
    const result = await writeCryptoState(getDatabase(), state);
    return result === "written"
      ? botNoContent()
      : new Response(null, { status: 409 });
  });
}
