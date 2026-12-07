import { deliveryFileName } from "@/ingestion/delivery-name";
import { reportKey } from "@/ingestion/delivery-report";
import {
  DELIVERIES_PREFIX,
  INCOMING_PREFIX,
} from "@/ingestion/receive-incoming";

export const UPLOAD_URL_TTL_SECONDS = 15 * 60;
// Durée maximale d'une URL signée en SigV4.
export const REPORT_URL_TTL_SECONDS = 7 * 24 * 60 * 60;

// Clés relatives au préfixe du bucket, comme dans `ObjectStore`.
export interface UploadStorage {
  exists(key: string): Promise<boolean>;
  presignPut(key: string, expiresIn: number, signedAt: Date): Promise<string>;
  presignGet(key: string, expiresIn: number, signedAt: Date): Promise<string>;
}

export interface UploadOffer {
  delivery: string;
  upload_url: string;
  report_url: string;
  expires_at: string;
}

export type UploadOfferResult =
  { kind: "offered"; offer: UploadOffer } | { kind: "taken"; delivery: string };

// Le ZIP reste dans `deliveries/` après traitement : un nom présent dans
// `incoming/` ou `deliveries/` est déjà pris, et le renvoyer serait refusé.
export async function offerUpload(
  storage: UploadStorage,
  now: Date,
): Promise<UploadOfferResult> {
  const delivery = deliveryFileName(now);
  const incoming = `${INCOMING_PREFIX}${delivery}`;
  const found = await Promise.all(
    [incoming, `${DELIVERIES_PREFIX}${delivery}`].map((key) =>
      storage.exists(key),
    ),
  );
  if (found.includes(true)) return { kind: "taken", delivery };
  const [uploadUrl, reportUrl] = await Promise.all([
    storage.presignPut(incoming, UPLOAD_URL_TTL_SECONDS, now),
    storage.presignGet(reportKey(delivery), REPORT_URL_TTL_SECONDS, now),
  ]);
  const expiresAt = new Date(now.getTime() + UPLOAD_URL_TTL_SECONDS * 1000);
  return {
    kind: "offered",
    offer: {
      delivery,
      upload_url: uploadUrl,
      report_url: reportUrl,
      expires_at: expiresAt.toISOString(),
    },
  };
}
