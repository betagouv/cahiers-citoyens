import { refresh } from "next/cache";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { moderateReport } from "@/lib/admin/moderate-report";
import { moderate } from "./actions";

vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/db/client", () => ({ getDatabase: vi.fn(() => "db") }));
vi.mock("@/lib/admin/moderate-report", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/admin/moderate-report")>()),
  moderateReport: vi.fn(),
}));

const ID = "0b6c1f0e-3c1a-4d2b-9e8f-1a2b3c4d5e6f";
const NOW = new Date("2026-12-10T10:00:00Z");

function form(action: string): FormData {
  const data = new FormData();
  data.set("reportId", ID);
  data.set("action", action);
  return data;
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  vi.stubEnv("ADMIN_PAGE_ENABLED", "true");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.mocked(moderateReport).mockReset();
  vi.mocked(refresh).mockReset();
});

describe("moderate", () => {
  it("tranche le signalement et rafraîchit la page", async () => {
    vi.mocked(moderateReport).mockResolvedValue({
      result: "hidden",
      notebookId: "CC_A",
      page: 3,
    });

    await expect(moderate({ status: "idle" }, form("hide"))).resolves.toEqual({
      status: "done",
      result: "hidden",
      notebookId: "CC_A",
      page: 3,
    });
    expect(moderateReport).toHaveBeenCalledWith(
      "db",
      { reportId: ID, action: "hide" },
      NOW,
    );
    expect(refresh).toHaveBeenCalled();
  });

  it("refuse une action inconnue", async () => {
    await expect(moderate({ status: "idle" }, form("delete"))).resolves.toEqual(
      { status: "invalid" },
    );
    expect(moderateReport).not.toHaveBeenCalled();
  });

  it("ne fait rien sur un serveur où l'admin est fermé", async () => {
    vi.stubEnv("ADMIN_PAGE_ENABLED", "");

    await expect(moderate({ status: "idle" }, form("hide"))).resolves.toEqual({
      status: "invalid",
    });
    expect(moderateReport).not.toHaveBeenCalled();
  });

  it.each([
    [new Error("connexion refusée"), "connexion refusée"],
    ["délai dépassé", "délai dépassé"],
  ])("journalise l'échec %j", async (error, message) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(moderateReport).mockRejectedValue(error);

    await expect(moderate({ status: "idle" }, form("keep"))).resolves.toEqual({
      status: "failed",
    });
    expect(log).toHaveBeenCalledWith(
      JSON.stringify({
        event: "admin.moderation-failed",
        reportId: ID,
        action: "keep",
        error: message,
      }),
    );
    expect(refresh).not.toHaveBeenCalled();
    log.mockRestore();
  });
});
