import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BASE_URL,
  SECRET,
  memoryAuth,
  signedInCookie,
} from "@/test/admin-auth";
import { notebookExists } from "@/lib/notebooks";
import { config, proxy } from "./proxy";

vi.mock("@/lib/admin/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/admin/auth")>()),
  getAdminAuth: () => auth,
}));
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

const auth = memoryAuth();

function stubAccounts() {
  vi.stubEnv("BETTER_AUTH_SECRET", SECRET);
  vi.stubEnv("BETTER_AUTH_URL", BASE_URL);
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

    it("laisse passer sans comptes configurés", async () => {
      const response = await proxy(request("/admin"));

      expect(response.headers.get("x-middleware-next")).toBe("1");
      expect(notebookExists).not.toHaveBeenCalled();
    });

    it("envoie se connecter une page demandée sans session", async () => {
      stubAccounts();

      const response = await proxy(request("/admin?vue=handled"));

      expect(response.status).toBe(307);
      expect(response.headers.get("location")).toBe(
        `${BASE_URL}/admin/connexion?retour=%2Fadmin%3Fvue%3Dhandled`,
      );
    });

    it.each([
      ["une action", "/admin", "POST"],
      ["une image", "/admin/pages/CC_A/3", "GET"],
    ])("répond 401 à %s sans session", async (_name, path, method) => {
      stubAccounts();

      const response = await proxy(request(path, { method }));

      expect(response.status).toBe(401);
    });

    it("laisse ouvertes les pages de connexion", async () => {
      stubAccounts();

      for (const path of [
        "/admin/connexion",
        "/admin/connexion/double-authentification",
      ]) {
        const response = await proxy(request(path));
        expect(response.headers.get("x-middleware-next")).toBe("1");
      }
    });

    it("envoie activer la double authentification au premier passage", async () => {
      stubAccounts();
      const cookie = await signedInCookie(auth, false);

      const page = await proxy(request("/admin/recherches", { cookie }));
      const action = await proxy(request("/admin", { method: "POST", cookie }));

      expect(page.headers.get("location")).toBe(
        `${BASE_URL}/admin/connexion/double-authentification?retour=%2Fadmin%2Frecherches`,
      );
      expect(action.status).toBe(401);
    });

    it("laisse passer un compte connecté avec sa double authentification", async () => {
      stubAccounts();

      const response = await proxy(
        request("/admin/recherches", {
          cookie: await signedInCookie(auth, true),
        }),
      );

      expect(response.headers.get("x-middleware-next")).toBe("1");
    });

    it("ferme la page sur une configuration incomplète", async () => {
      vi.stubEnv("BETTER_AUTH_SECRET", SECRET);
      const log = vi
        .spyOn(console, "error")
        .mockImplementation(() => undefined);

      const response = await proxy(request("/admin"));

      expect(response.status).toBe(503);
      expect(log).toHaveBeenCalledWith(
        JSON.stringify({
          event: "admin.misconfigured",
          missing: ["BETTER_AUTH_URL"],
        }),
      );
      log.mockRestore();
    });
  });
});
