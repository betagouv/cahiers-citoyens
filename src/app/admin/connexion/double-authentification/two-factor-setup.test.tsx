// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { type Mounted, mount, unmount } from "@/test/dom";
import {
  failure,
  fakeAuthClient,
  fill,
  submit,
} from "@/test/admin-auth-client";
import { TwoFactorSetup } from "./two-factor-setup";

vi.mock("@/lib/admin/auth-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/admin/auth-client")>()),
  authClient: (await import("@/test/admin-auth-client")).fakeAuthClient,
}));

const URI =
  "otpauth://totp/Cahiers%20citoyens%20(admin):camille%40exemple.gouv.fr?secret=LI2TAND2GBHUK2LQ&issuer=Cahiers+citoyens+%28admin%29&digits=6&period=30";

let mounted: Mounted;
const assign = vi.fn();

beforeEach(async () => {
  vi.stubGlobal("location", { ...window.location, assign });
  mounted = await mount(<TwoFactorSetup returnTo="/admin" />);
});

afterEach(() => {
  unmount(mounted);
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

function alertText() {
  return mounted.container.querySelector('[role="alert"]')?.textContent;
}

async function confirmPassword() {
  await fill(mounted.container, { password: "mot-de-passe" });
  await submit(mounted.container);
}

it("montre le QR code et les codes de secours, puis active avec un premier code", async () => {
  fakeAuthClient.twoFactor.enable.mockResolvedValue({
    data: {
      method: "totp",
      totpURI: URI,
      backupCodes: ["AAAAA-11111", "BBBBB-22222"],
    },
    error: null,
  });
  fakeAuthClient.twoFactor.verifyTotp
    .mockResolvedValueOnce(failure(429))
    .mockResolvedValueOnce({ data: {}, error: null });

  await confirmPassword();

  expect(fakeAuthClient.twoFactor.enable).toHaveBeenCalledWith({
    password: "mot-de-passe",
  });
  await vi.waitFor(() => {
    expect(mounted.container.querySelector("img")?.getAttribute("src")).toMatch(
      /^data:image\/png;base64,/,
    );
  });
  expect(mounted.container.textContent).toContain(
    "saisissez cette clé : LI2TAND2GBHUK2LQ",
  );
  expect(
    [...mounted.container.querySelectorAll("li code")].map(
      (code) => code.textContent,
    ),
  ).toEqual(["AAAAA-11111", "BBBBB-22222"]);

  await fill(mounted.container, { code: "123456" });
  await submit(mounted.container);
  expect(alertText()).toBe(
    "Trop de tentatives. Patientez quelques minutes avant de réessayer.",
  );
  await fill(mounted.container, { code: "123456" });
  await submit(mounted.container);
  expect(fakeAuthClient.twoFactor.verifyTotp).toHaveBeenLastCalledWith({
    code: "123456",
  });
  expect(assign).toHaveBeenCalledWith("/admin");
});

it("montre l'erreur d'un mauvais mot de passe", async () => {
  fakeAuthClient.twoFactor.enable.mockResolvedValue(
    failure(400, "INVALID_PASSWORD"),
  );

  await confirmPassword();

  expect(alertText()).toBe("Mot de passe incorrect.");
});

it.each([
  [{ method: "otp" }],
  [{ method: "totp", totpURI: "otpauth://totp/x", backupCodes: [] }],
])("signale une réponse sans secret TOTP : %j", async (data) => {
  fakeAuthClient.twoFactor.enable.mockResolvedValue({ data, error: null });

  await confirmPassword();

  expect(alertText()).toBe("La connexion n’a pas abouti. Réessayez.");
});
