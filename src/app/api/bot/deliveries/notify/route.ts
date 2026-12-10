import { handleBotCall } from "@/lib/bot-api/bot-route";
import { acceptDeliveryNotice } from "@/lib/delivery-notify/start-ingest";

// L'assistant Tchap signale ici un dépôt, comme Condorcet par
// `/api/deliveries/notify`, dont il partage la limite de fréquence.
export async function POST(request: Request) {
  return handleBotCall(request, async () => acceptDeliveryNotice());
}
