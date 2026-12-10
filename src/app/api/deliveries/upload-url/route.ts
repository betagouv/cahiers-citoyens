import { hasBearerToken } from "@/lib/delivery-notify/bearer-token";
import { offerUploadResponse } from "@/lib/delivery-upload/offer-upload-response";

// Condorcet demande ici une URL signée pour déposer son ZIP dans `incoming/`,
// avec le jeton de `/api/deliveries/notify` : il n'a besoin d'aucun accès S3.
export async function POST(request: Request) {
  const authorization = request.headers.get("authorization");
  if (!hasBearerToken(authorization, process.env.DELIVERY_NOTIFY_TOKEN)) {
    return new Response(null, { status: 401 });
  }
  return offerUploadResponse();
}
