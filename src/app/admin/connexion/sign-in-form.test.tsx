// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { type Mounted, click, mount, unmount } from "@/test/dom";
import {
  failure,
  fakeAuthClient,
  fill,
  submit,
} from "@/test/admin-auth-client";
import { SignInForm } from "./sign-in-form";

vi.mock("@/lib/admin/auth-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/admin/auth-client")>()),
  authClient: (await import("@/test/admin-auth-client")).fakeAuthClient,
}));

let mounted: Mounted;
const assign = vi.fn();

beforeEach(async () => {
  vi.stubGlobal("location", { ...window.location, assign });
  mounted = await mount(<SignInForm returnTo="/admin/recherches" />);
});

afterEach(() => {
  unmount(mounted);
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

async function signIn() {
  await fill(mounted.container, {
    email: "camille@exemple.gouv.fr",
    password: "mot-de-passe",
  });
  await submit(mounted.container);
}

it("envoie activer la double authentification au premier passage", async () => {
  fakeAuthClient.signIn.email.mockResolvedValue({
    data: { redirect: false },
    error: null,
  });

  await signIn();

  expect(fakeAuthClient.signIn.email).toHaveBeenCalledWith({
    email: "camille@exemple.gouv.fr",
    password: "mot-de-passe",
  });
  expect(assign).toHaveBeenCalledWith(
    "/admin/connexion/double-authentification?retour=%2Fadmin%2Frecherches",
  );
});

it("montre l'erreur d'un mauvais mot de passe", async () => {
  fakeAuthClient.signIn.email.mockResolvedValue(
    failure(401, "INVALID_EMAIL_OR_PASSWORD"),
  );

  await signIn();

  expect(mounted.container.querySelector('[role="alert"]')?.textContent).toBe(
    "Adresse ou mot de passe incorrect.",
  );
  expect(assign).not.toHaveBeenCalled();
  const email = mounted.container.querySelector("input[name=email]");
  expect(email instanceof HTMLInputElement && email.value).toBe(
    "camille@exemple.gouv.fr",
  );
});

it("demande le code, puis mène à la page demandée", async () => {
  fakeAuthClient.signIn.email.mockResolvedValue({
    data: { twoFactorRedirect: true },
    error: null,
  });
  fakeAuthClient.twoFactor.verifyTotp
    .mockResolvedValueOnce(failure(401, "INVALID_CODE"))
    .mockResolvedValueOnce({ data: {}, error: null });

  await signIn();
  expect(mounted.container.textContent).toContain("Code à 6 chiffres");

  await fill(mounted.container, { code: " 123456 " });
  await submit(mounted.container);
  expect(mounted.container.querySelector('[role="alert"]')?.textContent).toBe(
    "Code incorrect. Vérifiez l’heure du téléphone, puis réessayez.",
  );

  await fill(mounted.container, { code: "123456" });
  await submit(mounted.container);
  expect(fakeAuthClient.twoFactor.verifyTotp).toHaveBeenLastCalledWith({
    code: "123456",
  });
  expect(assign).toHaveBeenCalledWith("/admin/recherches");
});

it("accepte un code de secours", async () => {
  fakeAuthClient.signIn.email.mockResolvedValue({
    data: { twoFactorRedirect: true },
    error: null,
  });
  fakeAuthClient.twoFactor.verifyBackupCode.mockResolvedValue({
    data: {},
    error: null,
  });
  await signIn();

  const toggle = [...mounted.container.querySelectorAll("button")].find(
    (button) => button.textContent === "Utiliser un code de secours",
  );
  if (toggle === undefined) throw new Error("pas de bouton");
  await click(toggle);
  expect(mounted.container.textContent).toContain("Code de secours");
  await fill(mounted.container, { code: "WWFaA-GQtQD" });
  await submit(mounted.container);

  expect(fakeAuthClient.twoFactor.verifyBackupCode).toHaveBeenCalledWith({
    code: "WWFaA-GQtQD",
  });
  expect(assign).toHaveBeenCalledWith("/admin/recherches");
  await click(toggle);
  expect(mounted.container.textContent).toContain(
    "Utiliser un code de secours",
  );
});
