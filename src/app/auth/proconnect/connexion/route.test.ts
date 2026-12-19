import { NextRequest } from "next/server";
import { afterEach, expect, it, vi } from "vitest";
import { startLogin } from "@/lib/admin/proconnect";
import { stubProConnect } from "../test-env";
import { GET } from "./route";

vi.mock("@/lib/admin/proconnect", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/admin/proconnect")>()),
  startLogin: vi.fn(),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.mocked(startLogin).mockReset();
});

it("renvoie à l'admin quand ProConnect n'est pas configuré", async () => {
  const response = await GET(
    new NextRequest("https://site.test/auth/proconnect/connexion"),
  );

  expect(response.headers.get("location")).toBe("https://site.test/admin");
  expect(startLogin).not.toHaveBeenCalled();
});

it("envoie vers ProConnect et garde la connexion en cours dans un cookie", async () => {
  stubProConnect();
  vi.mocked(startLogin).mockResolvedValue({
    url: new URL("https://proconnect.test/authorize?x=1"),
    cookie: "connexion-signee",
  });

  const response = await GET(
    new NextRequest(
      "https://site.test/auth/proconnect/connexion?retour=%2Fadmin%3Fvue%3Dhandled",
    ),
  );

  expect(startLogin).toHaveBeenCalledWith(
    expect.objectContaining({ clientId: "client" }),
    "https://site.test/auth/proconnect/callback",
    "/admin?vue=handled",
    expect.any(Number),
    {},
  );
  expect(response.headers.get("location")).toBe(
    "https://proconnect.test/authorize?x=1",
  );
  expect(response.cookies.get("admin_login")).toMatchObject({
    value: "connexion-signee",
    path: "/auth/proconnect",
    maxAge: 600,
    secure: true,
    httpOnly: true,
    sameSite: "lax",
  });
});

it("prend l'adresse publique du site derrière le routeur", async () => {
  stubProConnect();
  vi.mocked(startLogin).mockResolvedValue({
    url: new URL("https://proconnect.test/authorize"),
    cookie: "c",
  });

  const response = await GET(
    new NextRequest("http://localhost:3000/auth/proconnect/connexion", {
      headers: {
        host: "localhost:3000",
        "x-forwarded-host": "admin.exemple.test",
        "x-forwarded-proto": "https",
      },
    }),
  );

  expect(vi.mocked(startLogin).mock.calls[0]?.[1]).toBe(
    "https://admin.exemple.test/auth/proconnect/callback",
  );
  expect(response.cookies.get("admin_login")?.secure).toBe(true);
});

it("prend l'hôte de l'en-tête Host", async () => {
  vi.mocked(startLogin).mockReset();

  const response = await GET(
    new NextRequest("http://localhost:3000/auth/proconnect/connexion", {
      headers: { host: "site.test" },
    }),
  );

  expect(response.headers.get("location")).toBe("http://site.test/admin");
});

it("ne renvoie jamais hors de l'admin", async () => {
  stubProConnect();
  vi.mocked(startLogin).mockResolvedValue({
    url: new URL("https://proconnect.test/authorize"),
    cookie: "c",
  });

  await GET(
    new NextRequest(
      "http://site.test/auth/proconnect/connexion?retour=https://ailleurs.test",
    ),
  );

  expect(vi.mocked(startLogin).mock.calls[0]?.[2]).toBe("/admin");
});
