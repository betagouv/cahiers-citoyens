import { NextRequest } from "next/server";
import { afterEach, expect, it, vi } from "vitest";
import { SESSION_COOKIE, sealToken } from "@/lib/admin/admin-auth";
import { logoutUrl } from "@/lib/admin/proconnect";
import { SECRET, stubProConnect } from "../test-env";
import { GET } from "./route";

vi.mock("@/lib/admin/proconnect", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/admin/proconnect")>()),
  logoutUrl: vi.fn(),
}));

function logout(cookie?: string) {
  return GET(
    new NextRequest("https://site.test/auth/proconnect/deconnexion", {
      headers: cookie === undefined ? {} : { cookie },
    }),
  );
}

const SESSION = `${SESSION_COOKIE}=${sealToken(SECRET, SESSION_COOKIE, {
  email: "camille@exemple.gouv.fr",
  idToken: "jeton-id",
  expiresAt: Date.now() + 60_000,
})}`;

afterEach(() => {
  vi.unstubAllEnvs();
  vi.mocked(logoutUrl).mockReset();
});

it("ferme la session du site puis celle de ProConnect", async () => {
  stubProConnect();
  vi.mocked(logoutUrl).mockResolvedValue(
    new URL("https://proconnect.test/session/end?x=1"),
  );

  const response = await logout(SESSION);

  expect(logoutUrl).toHaveBeenCalledWith(
    expect.objectContaining({ clientId: "client" }),
    "jeton-id",
    "https://site.test/",
    {},
  );
  expect(response.headers.get("location")).toBe(
    "https://proconnect.test/session/end?x=1",
  );
  expect(response.cookies.get(SESSION_COOKIE)?.value).toBe("");
});

it("revient à l'accueil si ProConnect ne répond pas", async () => {
  stubProConnect();
  vi.mocked(logoutUrl).mockRejectedValue(new Error("injoignable"));

  const response = await logout(SESSION);

  expect(response.headers.get("location")).toBe("https://site.test/");
});

it.each([
  ["sans session", true, undefined],
  ["sans ProConnect configuré", false, SESSION],
])("revient à l'accueil %s", async (_name, configured, cookie) => {
  if (configured) stubProConnect();

  const response = await logout(cookie);

  expect(response.headers.get("location")).toBe("https://site.test/");
  expect(logoutUrl).not.toHaveBeenCalled();
});
