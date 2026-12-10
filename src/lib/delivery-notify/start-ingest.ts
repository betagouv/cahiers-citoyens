import { after } from "next/server";
import { runIngestJob } from "@/ingestion/ingest-job";
import { createThrottle } from "./throttle";

// Un passage au plus toutes les 30 s par processus, quelle que soit la route
// appelée : Condorcet et l'assistant Tchap partagent cette limite.
export const NOTIFY_INTERVAL_MS = 30_000;

const throttle = createThrottle(NOTIFY_INTERVAL_MS);

// Lance le job d'ingestion après la réponse, sans attendre. La réponse ne dit
// pas si un passage a été lancé : appel trop proche ou verrou tenu par le
// cron, le passage en cours ou le suivant traitera le dépôt.
export function acceptDeliveryNotice(): Response {
  if (throttle.tryStart(Date.now())) {
    after(async () => {
      await runIngestJob(["run"], process.env);
    });
  }
  return Response.json(
    { status: "accepted" },
    { status: 202, headers: { "cache-control": "no-store" } },
  );
}
