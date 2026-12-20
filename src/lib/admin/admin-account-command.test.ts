import { describe, expect, it, vi } from "vitest";
import { BASE_URL, EMAIL, SECRET, memoryAuth } from "@/test/admin-auth";
import { USAGE, runAdminAccount } from "./admin-account-command";

const ENV = { BETTER_AUTH_SECRET: SECRET, BETTER_AUTH_URL: BASE_URL };

async function run(args: string[], auth = memoryAuth()) {
  const lines: string[] = [];
  const code = await runAdminAccount(
    args,
    ENV,
    (text) => lines.push(text),
    () => auth,
  );
  return { code, output: lines.join("\n") };
}

describe("runAdminAccount", () => {
  it("ajoute un compte et affiche son mot de passe une fois", async () => {
    const auth = memoryAuth();

    const { code, output } = await run(["ajouter", EMAIL], auth);

    expect(code).toBe(0);
    expect(output).toMatch(
      /^Compte créé : camille@exemple\.gouv\.fr\nMot de passe, affiché une seule fois : [\w-]{24}\nÀ la première connexion/,
    );
    await expect(run(["lister"], auth)).resolves.toEqual({
      code: 0,
      output: `${EMAIL}\tdouble authentification à activer`,
    });
    await expect(run(["ajouter", EMAIL], auth)).resolves.toEqual({
      code: 1,
      output: `Un compte existe déjà pour ${EMAIL} : utilisez « reinitialiser ».`,
    });
  });

  it("réinitialise puis retire un compte", async () => {
    const auth = memoryAuth();
    await run(["ajouter", EMAIL], auth);

    const reset = await run(["reinitialiser", EMAIL], auth);
    expect(reset.code).toBe(0);
    expect(reset.output).toMatch(
      /^Compte réinitialisé : camille@exemple\.gouv\.fr\n/,
    );

    await expect(run(["retirer", EMAIL], auth)).resolves.toEqual({
      code: 0,
      output: `Compte supprimé : ${EMAIL}`,
    });
    await expect(run(["lister"], auth)).resolves.toEqual({
      code: 0,
      output: "Aucun compte.",
    });
    await expect(run(["retirer", EMAIL], auth)).resolves.toEqual({
      code: 1,
      output: `Aucun compte pour ${EMAIL}.`,
    });
  });

  it("liste l'état de la double authentification", async () => {
    const auth = memoryAuth();
    await run(["ajouter", EMAIL], auth);
    const context = await auth.$context;
    const found = await context.internalAdapter.findUserByEmail(EMAIL);
    await context.internalAdapter.updateUser(found?.user.id ?? "", {
      twoFactorEnabled: true,
    });

    await expect(run(["lister"], auth)).resolves.toEqual({
      code: 0,
      output: `${EMAIL}\tdouble authentification active`,
    });
  });

  it("refuse une adresse invalide", async () => {
    await expect(run(["ajouter", "camille"])).resolves.toEqual({
      code: 1,
      output: "Adresse invalide : camille",
    });
  });

  it.each([
    [[]],
    [["supprimer", EMAIL]],
    [["ajouter"]],
    [["ajouter", EMAIL, "de trop"]],
    [["lister", "x"]],
    [["toString", EMAIL]],
  ])("affiche l'usage pour %j", async (args) => {
    await expect(run(args)).resolves.toEqual({ code: 2, output: USAGE });
  });

  it("exige la configuration du site", async () => {
    const write = vi.fn();

    await expect(runAdminAccount(["lister"], {}, write)).resolves.toBe(1);

    expect(write).toHaveBeenCalledWith(
      "BETTER_AUTH_SECRET et BETTER_AUTH_URL sont obligatoires, comme sur le site.",
    );
  });
});

it("se branche par défaut sur la base du site", async () => {
  vi.resetModules();
  vi.doMock("./auth", async (importOriginal) => ({
    ...(await importOriginal<typeof import("./auth")>()),
    databaseAdapter: () => memoryAuth().options.database,
  }));
  const { runAdminAccount: fresh } = await import("./admin-account-command");
  const lines: string[] = [];

  await expect(
    fresh(["lister"], ENV, (text) => lines.push(text)),
  ).resolves.toBe(0);

  expect(lines).toEqual(["Aucun compte."]);
  vi.doUnmock("./auth");
});
