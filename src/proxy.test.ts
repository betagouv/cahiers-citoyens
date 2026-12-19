import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SESSION_COOKIE, sealToken } from "@/lib/admin/admin-auth";
import { notebookExists } from "@/lib/notebooks";
import { config, proxy } from "./proxy";

vi.mock("@/lib/notebooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/notebooks")>()),
  notebookExists: vi.fn(),
}));

function request(
  path: string,
  init: { method?: string; cookie?: string } = {},
) {
  return new NextRequest(`http://localhost:3000${path}`, {
    method: init.method,
    headers: init.cookie === undefined ? {} : { cookie: init.cookie },
  });
}

const SECRET = "s".repeat(32);

function stubProConnect() {
  vi.stubEnv("PROCONNECT_ISSUER", "https://proconnect.test/api/v2");
  vi.stubEnv("PROCONNECT_CLIENT_ID", "client");
  vi.stubEnv("PROCONNECT_CLIENT_SECRET", "secret");
  vi.stubEnv("ADMIN_SESSION_SECRET", SECRET);
  vi.stubEnv("ADMIN_EMAILS", "camille@exemple.gouv.fr");
}

function sessionCookie(expiresAt = Date.now() + 60_000) {
  const token = sealToken(SECRET, SESSION_COOKIE, {
    email: "camille@exemple.gouv.fr",
    idToken: "jeton-id",
    expiresAt,
  });
  return `${SESSION_COOKIE}=${token}`;
}

beforeEach(() => {
  vi.mocked(notebookExists).mockReset();
});

describe("proxy", () => {
  it("laisse passer un cahier qui existe", async () => {
    vi.mocked(notebookExists).mockResolvedValue(true);

    const response = await proxy(request("/notebooks/notebook-0001"));

    expect(notebookExists).toHaveBeenCalledWith("notebook-0001");
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(response.headers.get("x-middleware-rewrite")).toBeNull();
  });

  it("réécrit un cahier inconnu vers la page 404", async () => {
    vi.mocked(notebookExists).mockResolvedValue(false);

    const response = await proxy(request("/notebooks/inconnu"));

    expect(response.headers.get("x-middleware-rewrite")).toBe(
      "http://localhost:3000/_not-found",
    );
  });

  it("ne consulte pas la base pour un autre chemin", async () => {
    const response = await proxy(request("/notebooks/%E0%A4%A"));

    expect(notebookExists).not.toHaveBeenCalled();
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("ne s'applique qu'aux pages de cahier et à l'admin", () => {
    expect(config).toEqual({
      matcher: ["/notebooks/:id", "/admin", "/admin/:path*"],
    });
  });

  describe("admin", () => {
    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it("laisse passer sans ProConnect configuré", async () => {
      const response = await proxy(request("/admin"));

      expect(response.headers.get("x-middleware-next")).toBe("1");
      expect(notebookExists).not.toHaveBeenCalled();
    });

    it("envoie se connecter une page demandée sans session", async () => {
      stubProConnect();

      const response = await proxy(request("/admin?vue=handled"));

      expect(response.status).toBe(307);
      expect(response.headers.get("location")).toBe(
        "http://localhost:3000/auth/proconnect/connexion?retour=%2Fadmin%3Fvue%3Dhandled",
      );
    });

    it.each([
      ["une action", "/admin", "POST"],
      ["une image", "/admin/pages/CC_A/3", "GET"],
    ])("répond 401 à %s sans session", async (_name, path, method) => {
      stubProConnect();

      const response = await proxy(request(path, { method }));

      expect(response.status).toBe(401);
    });

    it("refuse une session expirée", async () => {
      stubProConnect();

      const response = await proxy(
        request("/admin", { cookie: sessionCookie(Date.now() - 1) }),
      );

      expect(response.status).toBe(307);
    });

    it("laisse passer une session valide", async () => {
      stubProConnect();

      const response = await proxy(
        request("/admin/recherches", { cookie: sessionCookie() }),
      );

      expect(response.headers.get("x-middleware-next")).toBe("1");
    });

    it("ferme la page sur une configuration incomplète", async () => {
      vi.stubEnv("PROCONNECT_ISSUER", "https://proconnect.test/api/v2");
      const log = vi
        .spyOn(console, "error")
        .mockImplementation(() => undefined);

      const response = await proxy(request("/admin"));

      expect(response.status).toBe(503);
      expect(log).toHaveBeenCalledWith(
        JSON.stringify({
          event: "admin.misconfigured",
          missing: [
            "PROCONNECT_CLIENT_ID",
            "PROCONNECT_CLIENT_SECRET",
            "ADMIN_SESSION_SECRET",
            "ADMIN_EMAILS",
          ],
        }),
      );
      log.mockRestore();
    });
  });
});
