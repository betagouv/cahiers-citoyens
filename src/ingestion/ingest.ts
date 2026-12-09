import { errorMessage } from "./error-message";
import { type IngestCommand, parseIngestCommand } from "./ingest-command";
import { type JobRun, runIngest } from "./ingest-run";
import {
  type Env,
  type IngestServices,
  type OpenStorage,
  openIngestServices,
} from "./ingest-services";
import { hidePage, showPage } from "./page-visibility";
import { runError } from "./run-error";
import { withdrawNotebook } from "./withdraw";

export interface CommandContext {
  env: Env;
  openStorage: OpenStorage;
  now: () => Date;
  // La ligne JSON du résultat, seule sortie standard de la commande.
  print: (line: string) => void;
  // Messages de suivi, en texte, sur la sortie d'erreur.
  log: (message: string) => void;
}

interface Outcome {
  report: object;
  ok: boolean;
}

function failedRun(startedAt: Date, finishedAt: Date, error: unknown): JobRun {
  return {
    event: "ingest.run",
    startedAt: startedAt.toISOString(),
    finishedAt: finishedAt.toISOString(),
    locked: false,
    deliveries: [],
    duplicates: [],
    embedded: 0,
    errors: [runError("run", error)],
  };
}

type ActionCommand = Exclude<IngestCommand, { kind: "run" }>;

function actionReport(command: ActionCommand): object {
  switch (command.kind) {
    case "withdraw":
      return {
        event: "ingest.withdraw",
        id: command.id,
        reason: command.reason,
      };
    case "hide-page":
    case "show-page":
      return {
        event: `ingest.${command.kind}`,
        id: command.id,
        page: command.page,
      };
  }
}

// Une page introuvable sort en erreur : l'identifiant ou le numéro est faux,
// ou le cahier n'est pas publié.
async function performAction(
  command: ActionCommand,
  services: IngestServices,
  { now, log }: CommandContext,
): Promise<{ result: string; ok: boolean }> {
  switch (command.kind) {
    case "withdraw": {
      const deps = { db: services.db, storage: services.images, log };
      const result = await withdrawNotebook(deps, command.id, command.reason);
      return { result, ok: true };
    }
    case "hide-page": {
      const { id, page } = command;
      const result = await hidePage(services.db, id, page, now());
      return { result, ok: result !== "not-found" };
    }
    case "show-page": {
      const result = await showPage(services.db, command.id, command.page);
      return { result, ok: result !== "not-found" };
    }
  }
}

async function execute(
  command: IngestCommand,
  services: IngestServices,
  ctx: CommandContext,
): Promise<Outcome> {
  if (command.kind === "run") {
    const run = await runIngest({ ...services, now: ctx.now, log: ctx.log });
    return { report: run, ok: run.errors.length === 0 };
  }
  const report = actionReport(command);
  try {
    const { result, ok } = await performAction(command, services, ctx);
    return { report: { ...report, result }, ok };
  } catch (error) {
    return { report: { ...report, error: errorMessage(error) }, ok: false };
  }
}

function failure(
  command: IngestCommand,
  startedAt: Date,
  ctx: CommandContext,
  error: unknown,
): Outcome {
  if (command.kind === "run") {
    return { report: failedRun(startedAt, ctx.now(), error), ok: false };
  }
  return {
    report: { ...actionReport(command), error: errorMessage(error) },
    ok: false,
  };
}

async function outcome(args: string[], ctx: CommandContext): Promise<Outcome> {
  const startedAt = ctx.now();
  let command: IngestCommand;
  try {
    command = parseIngestCommand(args);
  } catch (error) {
    return {
      report: { event: "ingest.usage", error: errorMessage(error) },
      ok: false,
    };
  }
  let services: IngestServices;
  try {
    services = openIngestServices(ctx.env, ctx.openStorage, ctx.log);
  } catch (error) {
    return failure(command, startedAt, ctx, error);
  }
  try {
    return await execute(command, services, ctx);
  } finally {
    await services.close();
  }
}

// `ingest run` (le cron), `ingest withdraw <id> --reason …`, ou
// `ingest hide-page|show-page <id> <page>`. Écrit une ligne JSON et renvoie le
// code de sortie : 1 si la commande a rencontré une erreur.
export async function runIngestCommand(
  args: string[],
  ctx: CommandContext,
): Promise<number> {
  const { report, ok } = await outcome(args, ctx);
  ctx.print(JSON.stringify(report));
  return ok ? 0 : 1;
}
