import { refresh } from "next/cache";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { moderateReport } from "@/lib/admin/moderate-report";
import { announceDecision } from "@/lib/admin/tchap-sync";
import { moderate } from "./actions";
import { currentAdmin } from "./current-admin";

vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/db/client", () => ({ getDatabase: vi.fn(() => "db") }));
vi.mock("@/lib/admin/moderate-report", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/admin/moderate-report")>()),
  moderateReport: vi.fn(),
}));

vi.mock("./current-admin", () => ({ currentAdmin: vi.fn() }));
vi.mock("@/lib/admin/tchap-sync", () => ({ announceDecision: vi.fn() }));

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
  vi.mocked(currentAdmin).mockResolvedValue({
    mode: "open",
    handler: "page-admin",
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.mocked(moderateReport).mockReset();
  vi.mocked(refresh).mockReset();
  vi.mocked(announceDecision).mockReset();
  vi.unstubAllEnvs();
});

const HIDDEN = {
  result: "hidden",
  notebookId: "CC_A",
  page: 3,
  matrixEventId: "$evt",
} as const;

function stubTchap() {
  vi.stubEnv("TCHAP_HOMESERVER_URL", "https://matrix.example");
  vi.stubEnv("TCHAP_ACCESS_TOKEN", "jeton");
  vi.stubEnv("TCHAP_ROOM_ID", "!salon:example");
}

describe("moderate", () => {
  it("tranche le signalement et rafraîchit la page", async () => {
    vi.stubEnv("TCHAP_ROOM_ID", "");
    vi.mocked(moderateReport).mockResolvedValue(HIDDEN);

    await expect(moderate({ status: "idle" }, form("hide"))).resolves.toEqual({
      status: "done",
      ...HIDDEN,
    });
    expect(moderateReport).toHaveBeenCalledWith(
      "db",
      { reportId: ID, action: "hide", handledBy: "page-admin" },
      NOW,
    );
    expect(refresh).toHaveBeenCalled();
    expect(announceDecision).not.toHaveBeenCalled();
  });

  it("prévient le salon Tchap de la décision", async () => {
    stubTchap();
    vi.mocked(moderateReport).mockResolvedValue(HIDDEN);

    await expect(moderate({ status: "idle" }, form("hide"))).resolves.toEqual({
      status: "done",
      ...HIDDEN,
    });
    expect(announceDecision).toHaveBeenCalledWith(
      {
        homeserverUrl: "https://matrix.example",
        accessToken: "jeton",
        roomId: "!salon:example",
      },
      { reportId: ID, handledBy: "page-admin", eventId: "$evt", ...HIDDEN },
      NOW,
      fetch,
    );
  });

  it.each([
    [{ ...HIDDEN, matrixEventId: null }],
    [{ result: "report-not-found" } as const],
  ])("ne prévient pas le salon pour %j", async (outcome) => {
    stubTchap();
    vi.mocked(moderateReport).mockResolvedValue(outcome);

    await moderate({ status: "idle" }, form("hide"));

    expect(announceDecision).not.toHaveBeenCalled();
  });

  it.each([
    [new Error("Tchap en 502"), "Tchap en 502"],
    ["délai dépassé", "délai dépassé"],
  ])("garde la décision si Tchap échoue (%j)", async (error, message) => {
    stubTchap();
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(moderateReport).mockResolvedValue(HIDDEN);
    vi.mocked(announceDecision).mockRejectedValue(error);

    await expect(moderate({ status: "idle" }, form("hide"))).resolves.toEqual({
      status: "done",
      ...HIDDEN,
      tchap: "failed",
    });
    expect(log).toHaveBeenCalledWith(
      JSON.stringify({
        event: "admin.tchap-failed",
        reportId: ID,
        error: message,
      }),
    );
    log.mockRestore();
  });

  it("refuse sans session, sans rien lire", async () => {
    vi.mocked(currentAdmin).mockResolvedValue(undefined);

    await expect(moderate({ status: "idle" }, form("hide"))).resolves.toEqual({
      status: "signed-out",
    });
    expect(moderateReport).not.toHaveBeenCalled();
  });

  it("inscrit l'adresse de l'admin connecté", async () => {
    vi.mocked(currentAdmin).mockResolvedValue({
      mode: "proconnect",
      handler: "camille@exemple.gouv.fr",
    });
    vi.mocked(moderateReport).mockResolvedValue(HIDDEN);

    await moderate({ status: "idle" }, form("hide"));

    expect(moderateReport).toHaveBeenCalledWith(
      "db",
      { reportId: ID, action: "hide", handledBy: "camille@exemple.gouv.fr" },
      NOW,
    );
  });

  it("refuse une action inconnue", async () => {
    await expect(moderate({ status: "idle" }, form("delete"))).resolves.toEqual(
      { status: "invalid" },
    );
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
