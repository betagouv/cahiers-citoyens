import { handleBotCall } from "@/lib/bot-api/bot-route";
import { offerUploadResponse } from "@/lib/delivery-upload/offer-upload-response";

// L'assistant Tchap demande ici les URL signées d'un dépôt envoyé par un
// modérateur, comme Condorcet par `/api/deliveries/upload-url`.
export async function POST(request: Request) {
  return handleBotCall(request, offerUploadResponse);
}
