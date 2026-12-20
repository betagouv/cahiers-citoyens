import { describe, expect, it } from "vitest";
import {
  EMAIL,
  callAuth,
  cookiesAfter,
  memoryAuth,
  totpCode,
} from "@/test/admin-auth";
import {
  addAccount,
  listAccounts,
  removeAccount,
  resetAccount,
} from "./admin-accounts";
import { readAdminSession } from "./admin-session";

type Auth = ReturnType<typeof memoryAuth>;

async function passwordOf(auth: Auth, email = EMAIL): Promise<string> {
  const outcome = await addAccount(auth, email);
  if (outcome.status !== "created") throw new Error(outcome.status);
  return outcome.password;
}

async function signIn(auth: Auth, password: string): Promise<Response> {
  return callAuth(auth, "/sign-in/email", { email: EMAIL, password });
}

async function sessionOf(auth: Auth, cookie: string) {
  return readAdminSession(auth, new Headers({ cookie }));
}

// Première connexion, puis activation : renvoie le secret TOTP.
async function enrol(auth: Auth, password: string): Promise<string> {
  const cookie = cookiesAfter(await signIn(auth, password));
  const enabled: unknown = await (
    await callAuth(auth, "/two-factor/enable", { password }, cookie)
  ).json();
  const uri =
    typeof enabled === "object" && enabled !== null && "totpURI" in enabled
      ? String(enabled.totpURI)
      : "";
  await callAuth(
    auth,
    "/two-factor/verify-totp",
    { code: totpCode(uri) },
    cookie,
  );
  return uri;
}

describe("addAccount", () => {
  it("crée un compte au mot de passe tiré au hasard, sans double authentification", async () => {
    const auth = memoryAuth();

    const outcome = await addAccount(auth, " Camille@Exemple.gouv.fr ");

    if (outcome.status !== "created") throw new Error(outcome.status);
    expect(outcome.email).toBe(EMAIL);
    expect(outcome.password).toMatch(/^[\w-]{24}$/);
    await expect(listAccounts(auth)).resolves.toEqual([
      { email: EMAIL, name: EMAIL, twoFactorEnabled: false },
    ]);
  });

  it("refuse une adresse déjà prise ou invalide", async () => {
    const auth = memoryAuth();
    await passwordOf(auth);

    await expect(addAccount(auth, EMAIL)).resolves.toEqual({
      status: "exists",
      email: EMAIL,
    });
    await expect(addAccount(auth, "camille")).resolves.toEqual({
      status: "invalid-email",
      email: "camille",
    });
  });
});

describe("le parcours de connexion", () => {
  it("donne une session sans double authentification au premier passage, puis exige le code", async () => {
    const auth = memoryAuth();
    const password = await passwordOf(auth);

    const first = cookiesAfter(await signIn(auth, password));
    await expect(sessionOf(auth, first)).resolves.toEqual({
      status: "needs-two-factor",
      email: EMAIL,
    });

    const uri = await enrol(auth, password);
    await expect(listAccounts(auth)).resolves.toEqual([
      { email: EMAIL, name: EMAIL, twoFactorEnabled: true },
    ]);

    const response = await signIn(auth, password);
    await expect(response.json()).resolves.toEqual({
      twoFactorRedirect: true,
      twoFactorMethods: ["totp"],
    });
    const pending = cookiesAfter(response);
    await expect(sessionOf(auth, pending)).resolves.toEqual({
      status: "signed-out",
    });
    const wrong = await callAuth(
      auth,
      "/two-factor/verify-totp",
      { code: "000000" },
      pending,
    );
    expect(wrong.status).toBe(401);
    const verified = await callAuth(
      auth,
      "/two-factor/verify-totp",
      { code: totpCode(uri) },
      pending,
    );
    await expect(
      sessionOf(auth, cookiesAfter(verified, pending)),
    ).resolves.toEqual({ status: "signed-in", email: EMAIL });
  });

  it("refuse un mauvais mot de passe et l'inscription", async () => {
    const auth = memoryAuth();
    await passwordOf(auth);

    expect((await signIn(auth, "mauvais-mot-de-passe")).status).toBe(401);
    expect(
      (
        await callAuth(auth, "/sign-up/email", {
          email: "intrus@exemple.fr",
          password: "un-mot-de-passe-long",
          name: "Intrus",
        })
      ).status,
    ).toBe(404);
  });

  it("ne laisse pas retirer la double authentification", async () => {
    const auth = memoryAuth();
    const password = await passwordOf(auth);
    await enrol(auth, password);

    const response = await callAuth(auth, "/two-factor/disable", { password });

    expect(response.status).toBe(404);
  });
});

describe("resetAccount", () => {
  it("change le mot de passe, ferme les sessions et fait refaire la double authentification", async () => {
    const auth = memoryAuth();
    const password = await passwordOf(auth);
    await enrol(auth, password);
    const cookie = cookiesAfter(await signIn(auth, password));

    const outcome = await resetAccount(auth, "CAMILLE@exemple.gouv.fr");

    if (outcome.status !== "reset") throw new Error(outcome.status);
    expect(outcome.password).not.toBe(password);
    await expect(sessionOf(auth, cookie)).resolves.toEqual({
      status: "signed-out",
    });
    expect((await signIn(auth, password)).status).toBe(401);
    const fresh = cookiesAfter(await signIn(auth, outcome.password));
    await expect(sessionOf(auth, fresh)).resolves.toEqual({
      status: "needs-two-factor",
      email: EMAIL,
    });
  });

  it("signale une adresse inconnue", async () => {
    await expect(
      resetAccount(memoryAuth(), "pas une adresse"),
    ).resolves.toEqual({
      status: "unknown",
      email: "pas une adresse",
    });
  });
});

describe("removeAccount", () => {
  it("supprime le compte et ses sessions", async () => {
    const auth = memoryAuth();
    const password = await passwordOf(auth);
    await enrol(auth, password);
    await passwordOf(auth, "dominique@exemple.gouv.fr");

    await expect(removeAccount(auth, EMAIL)).resolves.toEqual({
      status: "removed",
      email: EMAIL,
    });
    await expect(listAccounts(auth)).resolves.toEqual([
      {
        email: "dominique@exemple.gouv.fr",
        name: "dominique@exemple.gouv.fr",
        twoFactorEnabled: false,
      },
    ]);
    expect((await signIn(auth, password)).status).toBe(401);
  });

  it.each([
    ["Personne@exemple.fr", "personne@exemple.fr"],
    ["pas une adresse", "pas une adresse"],
  ])("signale une adresse inconnue : %j", async (email, expected) => {
    await expect(removeAccount(memoryAuth(), email)).resolves.toEqual({
      status: "unknown",
      email: expected,
    });
  });
});
