import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SESSION_COOKIE, openToken } from "@/lib/admin/admin-auth";
import { finishLogin } from "@/lib/admin/proconnect";
import { SECRET, stubProConnect } from "../test-env";
import { GET } from "./route";

vi.mock("@/lib/admin/proconnect", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/admin/proconnect")>()),
  finishLogin: vi.fn(),
}));

const URL_CALLBACK =
  "https://site.test/auth/proconnect/callback?code=c&state=e";

function callback() {
  return GET(
    new NextRequest(URL_CALLBACK, {
      headers: { cookie: "admin_login=connexion-signee" },
    }),
  );
}

const log = vi.spyOn(console, "error");

beforeEach(() => {
  stubProConnect();
  log.mockReset().mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.mocked(finishLogin).mockReset();
});

it("ouvre la session et revient où l'admin allait", async () => {
  const session = {
    email: "camille@exemple.gouv.fr",
    idToken: "jeton-id",
    expiresAt: 123,
  };
  vi.mocked(finishLogin).mockResolvedValue({
    status: "signed-in",
    session,
    returnTo: "/admin?vue=handled",
  });

  const response = await callback();

  expect(finishLogin).toHaveBeenCalledWith(
    expect.objectContaining({ clientId: "client" }),
    new URL(URL_CALLBACK),
    "connexion-signee",
    expect.any(Number),
    {},
  );
  expect(response.headers.get("location")).toBe(
    "https://site.test/admin?vue=handled",
  );
  const cookies = response.cookies.getAll();
  expect(cookies.find(({ name }) => name === "admin_login")?.value).toBe("");
  const sessionCookie = cookies.find(({ name }) => name === SESSION_COOKIE);
  expect(sessionCookie).toMatchObject({
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 8 * 3600,
  });
  expect(openToken(SECRET, SESSION_COOKIE, sessionCookie?.value)).toEqual(
    session,
  );
});

it("refuse une adresse non autorisée et la journalise", async () => {
  vi.mocked(finishLogin).mockResolvedValue({
    status: "refused",
    email: "autre@exemple.gouv.fr",
  });

  const response = await callback();

  expect(response.headers.get("location")).toBe(
    "https://site.test/auth/proconnect/refus?motif=adresse",
  );
  expect(log).toHaveBeenCalledWith(
    JSON.stringify({
      event: "admin.login-refused",
      email: "autre@exemple.gouv.fr",
    }),
  );
  expect(response.cookies.get(SESSION_COOKIE)).toBeUndefined();
});

it("refuse un retour invalide", async () => {
  vi.mocked(finishLogin).mockResolvedValue({ status: "invalid" });

  const response = await callback();

  expect(response.headers.get("location")).toBe(
    "https://site.test/auth/proconnect/refus?motif=erreur",
  );
  expect(log).not.toHaveBeenCalled();
});

it.each([
  [new Error("jeton invalide"), "jeton invalide"],
  ["délai dépassé", "délai dépassé"],
])("journalise un échec de ProConnect (%j)", async (error, message) => {
  vi.mocked(finishLogin).mockRejectedValue(error);

  const response = await callback();

  expect(response.headers.get("location")).toBe(
    "https://site.test/auth/proconnect/refus?motif=erreur",
  );
  expect(log).toHaveBeenCalledWith(
    JSON.stringify({ event: "admin.login-failed", error: message }),
  );
});

it("renvoie à l'admin quand ProConnect n'est pas configuré", async () => {
  vi.unstubAllEnvs();

  const response = await callback();

  expect(response.headers.get("location")).toBe("https://site.test/admin");
  expect(finishLogin).not.toHaveBeenCalled();
});
