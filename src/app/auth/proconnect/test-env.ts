import { vi } from "vitest";

export const SECRET = "s".repeat(32);

export function stubProConnect() {
  vi.stubEnv("PROCONNECT_ISSUER", "https://proconnect.test/api/v2");
  vi.stubEnv("PROCONNECT_CLIENT_ID", "client");
  vi.stubEnv("PROCONNECT_CLIENT_SECRET", "secret");
  vi.stubEnv("ADMIN_SESSION_SECRET", SECRET);
  vi.stubEnv("ADMIN_EMAILS", "camille@exemple.gouv.fr");
}
