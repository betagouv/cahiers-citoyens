import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { claimEpoch } from "@/lib/bot-api/crypto-state-store";
import { POST } from "./route";

vi.mock("@/db/client", () => ({ getDatabase: vi.fn(() => "db") }));
vi.mock("@/lib/bot-api/crypto-state-store", () => ({
  claimEpoch: vi.fn(async () => 4),
}));

const TOKEN = "jeton-api-fictif-0123456789";

function post(token = TOKEN): Request {
  return new Request("http://localhost/api/bot/epoch", {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
  });
}

beforeEach(() => {
  vi.stubEnv("BOT_API_TOKEN", TOKEN);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.mocked(claimEpoch).mockClear();
});

it("rend au worker sa nouvelle génération, sans cache", async () => {
  const response = await POST(post());

  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  await expect(response.json()).resolves.toEqual({ epoch: 4 });
  expect(claimEpoch).toHaveBeenCalledWith("db");
});

it("refuse un jeton faux sans toucher la base", async () => {
  const response = await POST(post("faux"));

  expect(response.status).toBe(401);
  expect(claimEpoch).not.toHaveBeenCalled();
});
