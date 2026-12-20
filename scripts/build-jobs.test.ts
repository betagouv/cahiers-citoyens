import { execFile } from "node:child_process";
import { cp, mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const run = promisify(execFile);

interface ProcessResult {
  code: number;
  stdout: string;
  stderr: string;
}

async function runNode(file: string, cwd: string): Promise<ProcessResult> {
  try {
    const { stdout, stderr } = await run("node", [file], {
      cwd,
      env: { PATH: process.env.PATH, NODE_ENV: "production" },
    });
    return { code: 0, stdout, stderr };
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      typeof error.code === "number" &&
      "stdout" in error &&
      typeof error.stdout === "string" &&
      "stderr" in error &&
      typeof error.stderr === "string"
    ) {
      return { code: error.code, stdout: error.stdout, stderr: error.stderr };
    }
    throw error;
  }
}

const JOBS = [
  "admin-account.mjs",
  "ingest.mjs",
  "load-geography.mjs",
  "tchap-bot.mjs",
];
// Le WebAssembly du chiffrement de l'assistant, chargé à côté du job.
const WASM = "pkg/matrix_sdk_crypto_wasm_bg.wasm";

describe("build-jobs", () => {
  let isolated = "";

  beforeAll(async () => {
    await import("./build-jobs.mjs");
    isolated = await mkdtemp(join(tmpdir(), "jobs-"));
    for (const file of [...JOBS, "pkg"]) {
      await cp(join("dist/jobs", file), join(isolated, file), {
        recursive: true,
      });
    }
  }, 30_000);

  afterAll(async () => {
    await rm(isolated, { recursive: true, force: true });
  });

  it("produit un seul fichier par job, et le WebAssembly du chiffrement", async () => {
    expect((await readdir("dist/jobs")).sort()).toEqual(
      [...JOBS, "pkg"].sort(),
    );
    expect(WebAssembly.validate(await readFile(join("dist/jobs", WASM)))).toBe(
      true,
    );
  });

  it("tourne sous Node sans node_modules, yauzl et le SDK S3 compris, et journalise l'échec en JSON", async () => {
    const result = await runNode("ingest.mjs", isolated);
    expect(result.code).toBe(1);
    expect(JSON.parse(result.stdout)).toMatchObject({
      event: "ingest.run",
      deliveries: [],
      errors: [{ scope: "run", message: "DATABASE_URL est obligatoire" }],
    });
  });

  it("lance le chargement géographique sous Node sans node_modules, en échec sans DATABASE_URL", async () => {
    const result = await runNode("load-geography.mjs", isolated);
    expect(result.code).toBe(1);
  });

  it("lance la gestion des comptes admin sous Node sans node_modules, en échec sans configuration", async () => {
    const result = await runNode("admin-account.mjs", isolated);
    expect(result).toEqual({
      code: 1,
      stdout:
        "BETTER_AUTH_SECRET et BETTER_AUTH_URL sont obligatoires, comme sur le site.\n",
      stderr: "",
    });
  });

  it("lance l'assistant Tchap sous Node sans node_modules, en échec sans configuration", async () => {
    const result = await runNode("tchap-bot.mjs", isolated);
    expect(result.code).toBe(1);
    expect(JSON.parse(result.stderr)).toEqual({
      event: "bot.unconfigured",
      missing: [
        "TCHAP_HOMESERVER_URL",
        "TCHAP_ACCESS_TOKEN",
        "DATABASE_READONLY_URL",
        "BOT_API_URL",
        "BOT_API_TOKEN",
        "BOT_CRYPTO_PASSPHRASE",
      ],
    });
  });
});
