import { writeCryptoState } from "@/lib/bot-api/crypto-state-store";
import { getDatabase } from "@/db/client";
import { botNoContent, handleBotRequest } from "@/lib/bot-api/bot-route";
import { parseCryptoState } from "@/lib/bot-api/contract";

// L'assistant Tchap garde ici, après chaque lot de `/sync`, son jeton de
// synchronisation et l'instantané chiffré de son appareil, qu'il relit au
// démarrage avec son accès en lecture seule.
export async function PUT(request: Request) {
  return handleBotRequest(request, parseCryptoState, async (state) => {
    await writeCryptoState(getDatabase(), state);
    return botNoContent();
  });
}
