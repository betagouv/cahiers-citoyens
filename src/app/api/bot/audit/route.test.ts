import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { recordAudit } from "@/lib/bot-api/audit-store";
import { POST } from "./route";

vi.mock("@/db/client", () => ({ getDatabase: vi.fn(() => "db") }));
vi.mock("@/lib/bot-api/audit-store", () => ({
  recordAudit: vi.fn(async () => {}),
}));

const TOKEN = "jeton-api-fictif-0123456789";

const ROW = {
  matrixUser: "@alice:matrix.test",
  room: "!equipe:matrix.test",
  tool: "mention",
  params: { targetEventId: "$q" },
  outcome: "help",
};

function audit(body: unknown, token = TOKEN): Request {
  return new Request("http://localhost/api/bot/audit", {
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
  vi.mocked(recordAudit).mockClear();
});

it("inscrit la ligne et répond 204", async () => {
  const response = await POST(audit(ROW));

  expect(response.status).toBe(204);
  expect(recordAudit).toHaveBeenCalledWith("db", ROW);
});

it("refuse un jeton faux ou un corps invalide sans toucher la base", async () => {
  const refused = await POST(audit(ROW, "faux"));
  const invalid = await POST(audit({ ...ROW, tool: undefined }));

  expect([refused.status, invalid.status]).toEqual([401, 400]);
  expect(recordAudit).not.toHaveBeenCalled();
});
