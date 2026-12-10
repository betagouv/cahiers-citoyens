import { parseS3Settings } from "../s3-storage";
import { createS3UploadStorage } from "./s3-upload-storage";
import { offerUpload } from "./upload-offer";
import { localBucketResponse, uploadOfferResponse } from "./upload-response";

// Les URL signées du dépôt de la minute, pour Condorcet comme pour
// l'assistant Tchap.
export async function offerUploadResponse(): Promise<Response> {
  if (process.env.LOCAL_BUCKET_DIR) return localBucketResponse();
  const storage = createS3UploadStorage(parseS3Settings(process.env));
  return uploadOfferResponse(await offerUpload(storage, new Date()));
}
