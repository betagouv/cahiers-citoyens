import { headers } from "next/headers";
import { afterEach, expect, it, vi } from "vitest";
import {
  BASE_URL,
  EMAIL,
  SECRET,
  memoryAuth,
  signedInCookie,
} from "@/test/admin-auth";
import { currentAdmin } from "./current-admin";

const auth = memoryAuth();

vi.mock("next/headers", () => ({ headers: vi.fn() }));
vi.mock("@/lib/admin/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/admin/auth")>()),
  getAdminAuth: () => auth,
}));

function stubAccounts() {
  vi.stubEnv("BETTER_AUTH_SECRET", SECRET);
  vi.stubEnv("BETTER_AUTH_URL", BASE_URL);
}

function withCookie(cookie: string) {
  vi.mocked(headers).mockResolvedValue(new Headers({ cookie }));
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.mocked(headers).mockReset();
});

it("agit en page-admin quand la page est ouverte", async () => {
  await expect(currentAdmin()).resolves.toEqual({
    mode: "open",
    handler: "page-admin",
  });
  expect(headers).not.toHaveBeenCalled();
});

it("agit sous l'adresse du compte connecté", async () => {
  stubAccounts();
  withCookie(await signedInCookie(auth, true, EMAIL));

  await expect(currentAdmin()).resolves.toEqual({
    mode: "accounts",
    handler: EMAIL,
  });
});

it("ne laisse pas agir un compte sans double authentification", async () => {
  stubAccounts();
  withCookie(await signedInCookie(auth, false));

  await expect(currentAdmin()).resolves.toBeUndefined();
});

it("ne laisse personne agir sans session ni sur une configuration incomplète", async () => {
  stubAccounts();
  withCookie("");
  await expect(currentAdmin()).resolves.toBeUndefined();

  vi.stubEnv("BETTER_AUTH_URL", "");
  await expect(currentAdmin()).resolves.toBeUndefined();
});
