import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { hidePage } from "@/ingestion/page-visibility";
import { POST } from "./route";

vi.mock("@/db/client", () => ({ getDatabase: vi.fn(() => "db") }));
vi.mock("@/ingestion/page-visibility", () => ({
  hidePage: vi.fn(async () => "hidden"),
}));

const TOKEN = "jeton-api-fictif-0123456789";

function hide(body: unknown, token = TOKEN): Request {
  return new Request("http://localhost/api/bot/pages/hide", {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.stubEnv("BOT_API_TOKEN", TOKEN);
  vi.useFakeTimers({ now: new Date("2026-12-09T10:00:00Z") });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
  vi.mocked(hidePage).mockClear();
});

it("masque la page et renvoie le résultat", async () => {
  const response = await POST(hide({ notebookId: "CC_A", page: 3 }));

  expect(response.status).toBe(200);
  await expect(response.json()).resolves.toEqual({ result: "hidden" });
  expect(hidePage).toHaveBeenCalledWith(
    "db",
    "CC_A",
    3,
    new Date("2026-12-09T10:00:00Z"),
  );
});

it("refuse un jeton faux ou un corps invalide sans toucher la base", async () => {
  const refused = await POST(hide({ notebookId: "CC_A", page: 3 }, "faux"));
  const invalid = await POST(hide({ notebookId: "CC_A" }));

  expect([refused.status, invalid.status]).toEqual([401, 400]);
  expect(hidePage).not.toHaveBeenCalled();
});
