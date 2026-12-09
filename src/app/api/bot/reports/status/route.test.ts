import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { setReportStatus } from "@/lib/page-report/report-store";
import { POST } from "./route";

vi.mock("@/db/client", () => ({ getDatabase: vi.fn(() => "db") }));
vi.mock("@/lib/page-report/report-store", () => ({
  setReportStatus: vi.fn(async () => "updated"),
}));

const TOKEN = "jeton-api-fictif-0123456789";
const ID = "0b6c1f0e-3c1a-4d2b-9e8f-1a2b3c4d5e6f";
const NOW = new Date("2026-12-09T10:00:00Z");
const CHANGE = {
  reportId: ID,
  status: "hidden",
  handledBy: "@modo:matrix.test",
};

function post(body: unknown, token = TOKEN): Request {
  return new Request("http://localhost/api/bot/reports/status", {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.stubEnv("BOT_API_TOKEN", TOKEN);
  vi.useFakeTimers({ now: NOW });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
  vi.mocked(setReportStatus).mockClear();
});

it("inscrit la décision et renvoie sa date", async () => {
  const response = await POST(post(CHANGE));

  expect(response.status).toBe(200);
  await expect(response.json()).resolves.toEqual({
    result: "updated",
    handledAt: "2026-12-09T10:00:00.000Z",
  });
  expect(setReportStatus).toHaveBeenCalledWith("db", CHANGE, NOW);
});

it("signale un signalement inconnu", async () => {
  vi.mocked(setReportStatus).mockResolvedValueOnce("not-found");

  const response = await POST(post(CHANGE));

  await expect(response.json()).resolves.toEqual({ result: "not-found" });
});

it("refuse un jeton faux ou un corps invalide sans toucher la base", async () => {
  const refused = await POST(post(CHANGE, "faux"));
  const invalid = await POST(post({ ...CHANGE, status: "open" }));

  expect([refused.status, invalid.status]).toEqual([401, 400]);
  expect(setReportStatus).not.toHaveBeenCalled();
});
