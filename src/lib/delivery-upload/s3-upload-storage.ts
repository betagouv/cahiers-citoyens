import {
  GetObjectCommand,
  HeadObjectCommand,
  NotFound,
  PutObjectCommand,
  type S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { type S3Settings, createS3Client, prefixedKey } from "@/lib/s3-storage";
import type { UploadStorage } from "./upload-offer";

// Sans ContentType signé ni somme de contrôle exigée (réglages de
// `createS3Client`), un simple `curl -T fichier "$URL"` suffit pour déposer.
export function createS3UploadStorage(
  settings: S3Settings,
  client: S3Client = createS3Client(settings),
): UploadStorage {
  const { bucket, prefix } = settings;
  function target(key: string) {
    return { Bucket: bucket, Key: prefixedKey(prefix, key) };
  }
  return {
    async exists(key) {
      try {
        await client.send(new HeadObjectCommand(target(key)));
        return true;
      } catch (error) {
        if (error instanceof NotFound) return false;
        throw error;
      }
    },
    presignPut(key, expiresIn, signingDate) {
      return getSignedUrl(client, new PutObjectCommand(target(key)), {
        expiresIn,
        signingDate,
      });
    },
    presignGet(key, expiresIn, signingDate) {
      return getSignedUrl(client, new GetObjectCommand(target(key)), {
        expiresIn,
        signingDate,
      });
    },
  };
}
