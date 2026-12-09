import { describe, expect, it, vi } from "vitest";
import { createThrottle } from "@/lib/delivery-notify/throttle";
import { type SubmitReportDeps, submitReport } from "./submit-report";

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.append(name, value);
  return data;
}

const REPORT = form({
  notebook: "CC_A",
  page: "3",
  reason: "image",
  comment: "Floue.",
});

function setup(overrides: Partial<SubmitReportDeps> = {}) {
  const send = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
  const log = vi.fn<(line: string) => void>();
  const deps: SubmitReportDeps = {
    notebookExists: () => Promise.resolve(true),
    throttle: createThrottle(10_000),
    now: () => 0,
    origin: "https://site.test",
    send,
    log,
    ...overrides,
  };
  return { deps, send, log };
}

describe("submitReport", () => {
  it("envoie le message et répond sent", async () => {
    const { deps, send, log } = setup();

    await expect(submitReport(REPORT, deps)).resolves.toEqual({
      status: "sent",
    });

    expect(send).toHaveBeenCalledWith(
      [
        "Signalement : L’image est illisible",
        "Cahier CC_A, page 3",
        "https://site.test/notebooks/CC_A#page-3",
        "",
        "Commentaire : Floue.",
      ].join("\n"),
    );
    expect(log).not.toHaveBeenCalled();
  });

  it("répond invalid à un formulaire incomplet, sans rien envoyer", async () => {
    const { deps, send } = setup();

    await expect(submitReport(form({}), deps)).resolves.toEqual({
      status: "invalid",
    });
    expect(send).not.toHaveBeenCalled();
  });

  it("répond invalid pour un cahier non publié", async () => {
    const notebookExists = vi.fn(() => Promise.resolve(false));
    const { deps, send } = setup({ notebookExists });

    await expect(submitReport(REPORT, deps)).resolves.toEqual({
      status: "invalid",
    });
    expect(notebookExists).toHaveBeenCalledWith("CC_A");
    expect(send).not.toHaveBeenCalled();
  });

  it("répond busy moins de 10 s après le signalement précédent", async () => {
    let now = 0;
    const { deps, send } = setup({ now: () => now });

    await submitReport(REPORT, deps);
    now = 9_999;
    await expect(submitReport(REPORT, deps)).resolves.toEqual({
      status: "busy",
    });
    now = 10_000;
    await expect(submitReport(REPORT, deps)).resolves.toEqual({
      status: "sent",
    });
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("journalise et répond failed sans Tchap configuré", async () => {
    const { deps, log } = setup({ send: undefined });

    await expect(submitReport(REPORT, deps)).resolves.toEqual({
      status: "failed",
    });
    expect(log.mock.calls.map(([line]): unknown => JSON.parse(line))).toEqual([
      {
        event: "report.unsent",
        report: {
          notebookId: "CC_A",
          page: 3,
          reason: "image",
          comment: "Floue.",
        },
      },
    ]);
  });

  it("journalise l'erreur et répond failed quand l'envoi échoue", async () => {
    const send = vi.fn(() => Promise.reject(new Error("Tchap en 500")));
    const { deps, log } = setup({ send });

    await expect(submitReport(REPORT, deps)).resolves.toEqual({
      status: "failed",
    });
    expect(log.mock.calls.map(([line]): unknown => JSON.parse(line))).toEqual([
      { event: "report.failed", error: "Tchap en 500" },
    ]);
  });
});
