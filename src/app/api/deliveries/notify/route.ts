import { hasBearerToken } from "@/lib/delivery-notify/bearer-token";
import { acceptDeliveryNotice } from "@/lib/delivery-notify/start-ingest";

// Condorcet appelle cette route après un dépôt dans `incoming/`. Le corps est
// ignoré. La réponse part tout de suite, le job tourne ensuite dans ce
// processus.
export async function POST(request: Request) {
  const authorization = request.headers.get("authorization");
  if (!hasBearerToken(authorization, process.env.DELIVERY_NOTIFY_TOKEN)) {
    return new Response(null, { status: 401 });
  }
  return acceptDeliveryNotice();
}
