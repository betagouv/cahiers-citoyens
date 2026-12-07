import { hasBearerToken } from "@/lib/delivery-notify/bearer-token";
import { createS3UploadStorage } from "@/lib/delivery-upload/s3-upload-storage";
import { offerUpload } from "@/lib/delivery-upload/upload-offer";
import {
  localBucketResponse,
  uploadOfferResponse,
} from "@/lib/delivery-upload/upload-response";
import { parseS3Settings } from "@/lib/s3-storage";

// Condorcet demande ici une URL signée pour déposer son ZIP dans `incoming/`,
// avec le jeton de `/api/deliveries/notify` : il n'a besoin d'aucun accès S3.
export async function POST(request: Request) {
  const authorization = request.headers.get("authorization");
  if (!hasBearerToken(authorization, process.env.DELIVERY_NOTIFY_TOKEN)) {
    return new Response(null, { status: 401 });
  }
  if (process.env.LOCAL_BUCKET_DIR) return localBucketResponse();
  const storage = createS3UploadStorage(parseS3Settings(process.env));
  return uploadOfferResponse(await offerUpload(storage, new Date()));
}
