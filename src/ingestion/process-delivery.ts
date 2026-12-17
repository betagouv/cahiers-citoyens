import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Database } from "../db/client";
import { type UnhiddenPage, applyDelivery } from "./apply-delivery";
import {
  type DeliveryRow,
  MAX_ATTEMPTS,
  beginAttempt,
  markApplying,
  markRejected,
  moveDelivery,
  readDeliveryStatus,
} from "./delivery-rows";
import type { DeliveryStatus } from "./delivery-status";
import type { AnnounceStep } from "./delivery-steps";
import { errorMessage } from "./error-message";
import type { ImageStorage } from "./image-storage";
import type { ObjectStore } from "./object-store";
import { DELIVERIES_PREFIX } from "./receive-incoming";
import { type RunError, runError } from "./run-error";
import { verifyDelivery } from "./verify-delivery";

export interface ProcessDependencies {
  db: Database;
  store: ObjectStore;
  images: ImageStorage;
  announce: AnnounceStep;
  log: (message: string) => void;
}

export interface DeliveryMove {
  name: string;
  from: DeliveryStatus;
  to: DeliveryStatus;
}

export interface ProcessResult {
  move: DeliveryMove;
  errors: RunError[];
  // Pages masquées que le dépôt a remises en ligne, à signaler aux modérateurs.
  unhiddenPages: UnhiddenPage[];
}

interface Outcome {
  status: DeliveryStatus;
  unhiddenPages: UnhiddenPage[];
}

// Télécharge le ZIP dans un dossier temporaire, supprimé ensuite quoi qu'il
// arrive : le conteneur du cron a peu de disque.
async function withDownload<T>(
  store: ObjectStore,
  name: string,
  consume: (zipPath: string) => Promise<T>,
): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), "ingest-"));
  try {
    const zipPath = join(dir, name);
    await store.download(`${DELIVERIES_PREFIX}${name}`, zipPath);
    return await consume(zipPath);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function verifyAndApply(
  deps: ProcessDependencies,
  row: DeliveryRow,
): Promise<Outcome> {
  const status = await beginAttempt(deps.db, row);
  return withDownload(deps.store, row.name, async (zipPath) => {
    const result = await verifyDelivery(zipPath);
    if (!result.ok) {
      await markRejected(deps.db, row, result.errors);
      return { status: "rejected", unhiddenPages: [] };
    }
    if (status === "verifying") await markApplying(deps.db, row);
    await deps.announce({
      step: "applying",
      delivery: row.name,
      notebooks: result.delivery.notebooks.length,
    });
    const applied = await applyDelivery(
      { db: deps.db, storage: deps.images, log: deps.log },
      { id: row.id, zipPath, verified: result.delivery },
    );
    return {
      status: "applied",
      unhiddenPages: applied.kind === "applied" ? applied.unhiddenPages : [],
    };
  });
}

// Passe le dépôt à `failed` avec le message, et l'annonce. S'il a quitté son
// statut entre temps (appliqué, puis le recalcul des comptes a échoué), il le
// garde.
async function markFailed(
  deps: ProcessDependencies,
  row: DeliveryRow,
  message: string,
): Promise<DeliveryStatus> {
  const status = await readDeliveryStatus(deps.db, row.id, false);
  if (status === "applied" || status === "rejected" || status === "failed") {
    return status;
  }
  await moveDelivery(deps.db, row.id, status, "failed", { failure: message });
  await deps.announce({
    step: "attempt-failed",
    delivery: row.name,
    attempt: Math.min(row.attempts + 1, MAX_ATTEMPTS),
  });
  return "failed";
}

function exhausted(row: DeliveryRow): Error {
  return new Error(
    `${row.name} abandonné après ${row.attempts} tentatives interrompues`,
  );
}

// Mène un dépôt de `deliveries/` jusqu'à `applied` ou `rejected`. Une erreur
// de notre côté le passe à `failed`, relancé par les jobs suivants tant qu'il
// reste des tentatives.
export async function processDelivery(
  deps: ProcessDependencies,
  row: DeliveryRow,
): Promise<ProcessResult> {
  function move(to: DeliveryStatus): DeliveryMove {
    return { name: row.name, from: row.status, to };
  }
  const errors: RunError[] = [];
  try {
    if (row.attempts >= MAX_ATTEMPTS) throw exhausted(row);
    const { status, unhiddenPages } = await verifyAndApply(deps, row);
    return { move: move(status), errors, unhiddenPages };
  } catch (error) {
    errors.push(runError(row.name, error));
    try {
      const status = await markFailed(deps, row, errorMessage(error));
      return { move: move(status), errors, unhiddenPages: [] };
    } catch (markError) {
      errors.push(runError(row.name, markError));
      return { move: move(row.status), errors, unhiddenPages: [] };
    }
  }
}
