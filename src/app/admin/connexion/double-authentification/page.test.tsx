import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  BASE_URL,
  EMAIL,
  SECRET,
  memoryAuth,
  signedInCookie,
} from "@/test/admin-auth";
import { renderToHtml } from "@/test/render";
import SetupPage, { metadata } from "./page";

const auth = memoryAuth();

vi.mock("next/headers", () => ({ headers: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn(() => {
    throw new Error("redirection");
  }),
}));
vi.mock("@/lib/admin/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/admin/auth")>()),
  getAdminAuth: () => auth,
}));

beforeEach(() => {
  vi.stubEnv("BETTER_AUTH_SECRET", SECRET);
  vi.stubEnv("BETTER_AUTH_URL", BASE_URL);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.mocked(redirect).mockClear();
  vi.mocked(console.error).mockRestore();
});

function render(
  cookie: string,
  retour: string | string[] = "/admin/recherches",
) {
  vi.mocked(headers).mockResolvedValue(new Headers({ cookie }));
  return renderToHtml(
    <SetupPage
      params={Promise.resolve({})}
      searchParams={Promise.resolve({ retour })}
    />,
  );
}

it("n'est pas indexée", () => {
  expect(metadata.robots).toEqual({ index: false, follow: false });
});

it("fait activer la double authentification au premier passage", async () => {
  const html = await render(await signedInCookie(auth, false, EMAIL), [
    "/admin/recherches",
  ]);

  expect(html).toContain(`Connecté avec ${EMAIL}.`);
  expect(html).toContain("1. Confirmez votre mot de passe");
  expect(redirect).not.toHaveBeenCalled();
});

it("renvoie se connecter sans session", async () => {
  await render("");

  expect(redirect).toHaveBeenCalledWith(
    "/admin/connexion?retour=%2Fadmin%2Frecherches",
  );
});

it("renvoie à la page demandée quand la double authentification est active", async () => {
  await render(await signedInCookie(auth, true));

  expect(redirect).toHaveBeenCalledWith("/admin/recherches");
});

it("renvoie vers l'admin quand la page est ouverte", async () => {
  vi.unstubAllEnvs();

  await render("");

  expect(redirect).toHaveBeenCalledWith("/admin");
});
