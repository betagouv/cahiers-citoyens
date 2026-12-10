import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { writeCryptoState } from "@/lib/bot-api/crypto-state-store";
import { PUT } from "./route";

vi.mock("@/db/client", () => ({ getDatabase: vi.fn(() => "db") }));
vi.mock("@/lib/bot-api/crypto-state-store", () => ({
  writeCryptoState: vi.fn(async () => {}),
}));

const TOKEN = "jeton-api-fictif-0123456789";

function put(body: unknown, token = TOKEN): Request {
  return new Request("http://localhost/api/bot/crypto-state", {
    method: "PUT",
    headers: { authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
}

const STATE = { token: "s2", deviceId: "BOTDEVICE", store: "c3RvY2s=" };

beforeEach(() => {
  vi.stubEnv("BOT_API_TOKEN", TOKEN);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.mocked(writeCryptoState).mockClear();
});

it("garde le jeton avec l'appareil et répond 204", async () => {
  const response = await PUT(put(STATE));

  expect(response.status).toBe(204);
  expect(writeCryptoState).toHaveBeenCalledWith("db", {
    token: "s2",
    device: { deviceId: "BOTDEVICE", store: "c3RvY2s=" },
  });
});

it("refuse un jeton faux, ou un jeton sans appareil, sans toucher la base", async () => {
  const refused = await PUT(put(STATE, "faux"));
  const tokenOnly = await PUT(put({ value: "s2" }));

  expect([refused.status, tokenOnly.status]).toEqual([401, 400]);
  expect(writeCryptoState).not.toHaveBeenCalled();
});
