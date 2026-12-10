import { getDatabase } from "@/db/client";
import { botJson, handleBotCall } from "@/lib/bot-api/bot-route";
import { claimEpoch } from "@/lib/bot-api/crypto-state-store";

// Le worker de l'assistant Tchap prend ici la main à son démarrage : il
// reçoit une génération plus grande que toutes les précédentes, que porte
// ensuite chacune de ses écritures de l'état. Un worker encore en marche
// d'une génération précédente reçoit alors 409 et s'arrête.
export async function POST(request: Request) {
  return handleBotCall(request, async () =>
    botJson({ epoch: await claimEpoch(getDatabase()) }),
  );
}
