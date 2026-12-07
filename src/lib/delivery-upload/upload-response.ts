import type { UploadOfferResult } from "./upload-offer";

export const RETRY_AFTER_SECONDS = 60;

const NO_STORE = { "cache-control": "no-store" };

export function uploadOfferResponse(result: UploadOfferResult): Response {
  switch (result.kind) {
    case "offered":
      return Response.json(result.offer, { status: 200, headers: NO_STORE });
    case "taken":
      return Response.json(
        {
          error: `Le dépôt ${result.delivery} existe déjà : un seul dépôt par minute. Redemander un lien dans ${RETRY_AFTER_SECONDS} secondes.`,
        },
        {
          status: 409,
          headers: { ...NO_STORE, "retry-after": String(RETRY_AFTER_SECONDS) },
        },
      );
  }
}

// Une URL signée n'a de sens que pour un vrai bucket S3.
export function localBucketResponse(): Response {
  return Response.json(
    {
      error:
        "Lien d'envoi indisponible : ce serveur range les dépôts dans un dossier local (LOCAL_BUCKET_DIR), pas dans un bucket S3.",
    },
    { status: 503, headers: NO_STORE },
  );
}
