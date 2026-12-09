import { type ExecFileOptions, execFile } from "node:child_process";
import { join } from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

const run = promisify(execFile);
const SCRIPT = join(import.meta.dirname, "with-database.sh");

function withDatabase(args: string[], env: { DATABASE_URL?: string }) {
  const options: ExecFileOptions = {
    env: { NODE_ENV: "test", PATH: "/bin:/usr/bin", ...env },
  };
  return run("sh", [SCRIPT, ...args], options);
}

describe("with-database.sh", () => {
  it("lance la commande avec ses arguments quand DATABASE_URL est définie", async () => {
    const { stdout, stderr } = await withDatabase(
      ["sh", "-c", 'echo "lancé $0 $DATABASE_URL"', "migrate"],
      { DATABASE_URL: "postgres://test/app" },
    );

    expect(String(stdout)).toBe("lancé migrate postgres://test/app\n");
    expect(String(stderr)).toBe("");
  });

  it("transmet le code de sortie de la commande", async () => {
    await expect(
      withDatabase(["sh", "-c", "exit 3"], {
        DATABASE_URL: "postgres://test/app",
      }),
    ).rejects.toMatchObject({ code: 3 });
  });

  it.each([{}, { DATABASE_URL: "" }])(
    "sans DATABASE_URL, écrit une ligne et sort en succès sans lancer (%j)",
    async (env) => {
      const { stdout, stderr } = await withDatabase(
        ["sh", "-c", "echo lancé"],
        env,
      );

      expect(String(stdout)).toBe("");
      expect(String(stderr)).toBe(
        "DATABASE_URL absente : « sh -c echo lancé » n'est pas lancé.\n",
      );
    },
  );
});
