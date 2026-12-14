import { sql } from "drizzle-orm";
import { createReadStream } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { type Database, createDatabase } from "../../src/db/client";
import { departments } from "../../src/db/schema";
import { csvRows } from "../../src/debate/csv-rows";
import {
  MEETING_REPORT_FORM,
  meetingReportReader,
} from "../../src/debate/meeting-report";
import {
  ONLINE_CONTRIBUTION_FORMS,
  onlineContributionReader,
} from "../../src/debate/online-contribution";
import type {
  ContributionReader,
  DebateForm,
  ParsedContribution,
} from "../../src/debate/parsed-contribution";
import { type Env, requireEnv } from "../args";
import { writeContributions, writeForm } from "./write-contributions";

const BATCH_SIZE = 1000;

export interface ImportDebateOptions {
  databaseUrl: string;
  directory: string;
}

export function parseImportDebateOptions(
  args: string[],
  env: Env,
): ImportDebateOptions {
  const { positionals } = parseArgs({ args, allowPositionals: true });
  if (positionals.length !== 1) {
    throw new Error("usage : import-debate <dossier de l'export>");
  }
  return {
    databaseUrl: requireEnv(env, "DATABASE_URL"),
    directory: positionals[0],
  };
}

interface FileImport {
  form: DebateForm;
  open: (header: string[]) => ContributionReader;
}

function fileImports(known: ReadonlySet<string>): FileImport[] {
  return [
    ...ONLINE_CONTRIBUTION_FORMS.map((form) => ({
      form,
      open: (header: string[]) =>
        onlineContributionReader(header, form.id, known),
    })),
    {
      form: MEETING_REPORT_FORM,
      open: (header: string[]) => meetingReportReader(header, known),
    },
  ];
}

interface Counts {
  imported: number;
  skipped: number;
}

async function importFile(
  db: Database,
  path: string,
  { form, open }: FileImport,
): Promise<Counts> {
  const counts: Counts = { imported: 0, skipped: 0 };
  let reader: ContributionReader | undefined;
  let batch: ParsedContribution[] = [];
  const stream = createReadStream(path, { encoding: "utf8" });
  for await (const row of csvRows(stream)) {
    if (reader === undefined) {
      reader = open(row);
      await writeForm(db, form, reader.questions);
      continue;
    }
    const contribution = reader.parse(row);
    if (contribution === null) {
      counts.skipped++;
      continue;
    }
    batch.push(contribution);
    counts.imported++;
    if (batch.length === BATCH_SIZE) {
      await writeContributions(db, batch);
      batch = [];
    }
  }
  await writeContributions(db, batch);
  return counts;
}

async function knownDepartments(db: Database): Promise<Set<string>> {
  const rows = await db.select({ code: departments.code }).from(departments);
  if (rows.length === 0) {
    throw new Error("departments est vide : lancer d'abord db:seed");
  }
  return new Set(rows.map(({ code }) => code));
}

// Importe les contributions en ligne et les comptes rendus de l'export du
// Grand Débat. Relancé, il reprend sans doublon.
export async function runImportDebate(
  args: string[],
  env: Env,
  log: (message: string) => void = console.log,
): Promise<void> {
  const { databaseUrl, directory } = parseImportDebateOptions(args, env);
  const db = createDatabase(databaseUrl);
  try {
    const known = await knownDepartments(db);
    for (const file of fileImports(known)) {
      const path = join(directory, `${file.form.id}.csv`);
      const { imported, skipped } = await importFile(db, path, file);
      log(`${file.form.id} : ${imported} importées, ${skipped} écartées`);
    }
    // Les suggestions des champs « Mot-clé » et « Lieu » lisent ces comptes.
    await db.execute(sql`refresh materialized view debate_word_counts`);
    await db.execute(sql`refresh materialized view debate_stem_counts`);
    await db.execute(sql`refresh materialized view place_contribution_counts`);
    log("Comptes des mots recalculés");
  } finally {
    await db.$client.end();
  }
}
