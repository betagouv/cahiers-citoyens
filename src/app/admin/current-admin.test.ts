import { cookies } from "next/headers";
import { RequestCookiesAdapter } from "next/dist/server/web/spec-extension/adapters/request-cookies";
import { RequestCookies } from "next/dist/server/web/spec-extension/cookies";
import { afterEach, expect, it, vi } from "vitest";
import { SESSION_COOKIE, sealToken } from "@/lib/admin/admin-auth";
import { SECRET, stubProConnect } from "../auth/proconnect/test-env";
import { currentAdmin } from "./current-admin";

vi.mock("next/headers", () => ({ cookies: vi.fn() }));

function withCookie(value: string | undefined) {
  const headers = new Headers(
    value === undefined ? {} : { cookie: `${SESSION_COOKIE}=${value}` },
  );
  vi.mocked(cookies).mockResolvedValue(
    RequestCookiesAdapter.seal(new RequestCookies(headers)),
  );
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.mocked(cookies).mockReset();
});

it("agit en page-admin quand la page est ouverte", async () => {
  await expect(currentAdmin()).resolves.toEqual({
    mode: "open",
    handler: "page-admin",
  });
  expect(cookies).not.toHaveBeenCalled();
});

it("agit sous l'adresse de la session ProConnect", async () => {
  stubProConnect();
  withCookie(
    sealToken(SECRET, SESSION_COOKIE, {
      email: "camille@exemple.gouv.fr",
      idToken: "jeton-id",
      expiresAt: Date.now() + 60_000,
    }),
  );

  await expect(currentAdmin()).resolves.toEqual({
    mode: "proconnect",
    handler: "camille@exemple.gouv.fr",
  });
});

it("ne laisse personne agir sans session", async () => {
  stubProConnect();
  withCookie(undefined);

  await expect(currentAdmin()).resolves.toBeUndefined();
});

it("ne laisse personne agir sur une configuration incomplète", async () => {
  vi.stubEnv("ADMIN_EMAILS", "camille@exemple.gouv.fr");

  await expect(currentAdmin()).resolves.toBeUndefined();
});
