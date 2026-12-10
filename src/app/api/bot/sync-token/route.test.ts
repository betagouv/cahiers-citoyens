import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { writeSyncToken } from "@/lib/bot-api/sync-token-store";
import { PUT } from "./route";

vi.mock("@/db/client", () => ({ getDatabase: vi.fn(() => "db") }));
vi.mock("@/lib/bot-api/sync-token-store", () => ({ writeSyncToken: vi.fn(async () => {}) }));

const TOKEN = "jeton-api-fictif-0123456789";

function put(body: unknown, token = TOKEN): Request {
  return new Request("http://localhost/api/bot/sync-token", {
    method: "PUT",
    headers: { authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.stubEnv("BOT_API_TOKEN", TOKEN);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.mocked(writeSyncToken).mockClear();
});

it("garde le jeton et répond 204", async () => {
  const response = await PUT(put({ value: "s2" }));

  expect(response.status).toBe(204);
  expect(writeSyncToken).toHaveBeenCalledWith("db", "s2");
});

it("refuse un jeton faux ou un corps invalide sans toucher la base", async () => {
  const refused = await PUT(put({ value: "s2" }, "faux"));
  const invalid = await PUT(put({ value: "" }));

  expect([refused.status, invalid.status]).toEqual([401, 400]);
  expect(writeSyncToken).not.toHaveBeenCalled();
});
