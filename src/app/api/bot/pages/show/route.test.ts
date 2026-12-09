import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { showPage } from "@/ingestion/page-visibility";
import { POST } from "./route";

vi.mock("@/db/client", () => ({ getDatabase: vi.fn(() => "db") }));
vi.mock("@/ingestion/page-visibility", () => ({
  showPage: vi.fn(async () => "already-visible"),
}));

const TOKEN = "jeton-api-fictif-0123456789";

function show(body: unknown, token = TOKEN): Request {
  return new Request("http://localhost/api/bot/pages/show", {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.stubEnv("BOT_API_TOKEN", TOKEN);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.mocked(showPage).mockClear();
});

it("remet la page en ligne et renvoie le résultat", async () => {
  const response = await POST(show({ notebookId: "CC_A", page: 3 }));

  expect(response.status).toBe(200);
  await expect(response.json()).resolves.toEqual({
    result: "already-visible",
  });
  expect(showPage).toHaveBeenCalledWith("db", "CC_A", 3);
});

it("refuse un jeton faux ou un corps invalide sans toucher la base", async () => {
  const refused = await POST(show({ notebookId: "CC_A", page: 3 }, "faux"));
  const invalid = await POST(show({ notebookId: "CC_A", page: -1 }));

  expect([refused.status, invalid.status]).toEqual([401, 400]);
  expect(showPage).not.toHaveBeenCalled();
});
