import { afterEach, expect, it, vi } from "vitest";
import { BASE_URL, EMAIL, SECRET, memoryAuth } from "@/test/admin-auth";
import { GET, POST } from "./route";

const auth = memoryAuth();

vi.mock("@/lib/admin/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/admin/auth")>()),
  getAdminAuth: () => auth,
}));

afterEach(() => {
  vi.unstubAllEnvs();
});

function signIn() {
  return POST(
    new Request(`${BASE_URL}/api/auth/sign-in/email`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: BASE_URL },
      body: JSON.stringify({ email: EMAIL, password: "mauvais-mot-de-passe" }),
    }),
  );
}

it("n'existe pas sans comptes configurés", async () => {
  const response = await signIn();

  expect(response.status).toBe(404);
});

it("passe la requête à Better Auth", async () => {
  vi.stubEnv("BETTER_AUTH_SECRET", SECRET);
  vi.stubEnv("BETTER_AUTH_URL", BASE_URL);

  expect((await signIn()).status).toBe(401);
  const session = await GET(new Request(`${BASE_URL}/api/auth/get-session`));
  await expect(session.json()).resolves.toBeNull();
});
