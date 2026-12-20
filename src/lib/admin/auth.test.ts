import { afterEach, expect, it, vi } from "vitest";
import { getDatabase } from "@/db/client";
import { BASE_URL, SECRET } from "@/test/admin-auth";
import { getAdminAuth } from "./auth";

vi.mock("@/db/client", () => ({ getDatabase: vi.fn(() => ({})) }));

afterEach(() => {
  vi.mocked(getDatabase).mockClear();
});

it("construit Better Auth une fois par secret, sur la base du site", async () => {
  const config = { secret: SECRET, baseUrl: BASE_URL };

  const auth = getAdminAuth(config);

  expect(getAdminAuth({ ...config })).toBe(auth);
  expect(getDatabase).toHaveBeenCalledTimes(1);
  const context = await auth.$context;
  expect(context.baseURL).toBe(`${BASE_URL}/api/auth`);
  expect(context.options.telemetry).toEqual({ enabled: false });
  expect(getAdminAuth({ ...config, secret: "t".repeat(32) })).not.toBe(auth);
});
