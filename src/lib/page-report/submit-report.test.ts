import { describe, expect, it, vi } from "vitest";
import { createThrottle } from "@/lib/delivery-notify/throttle";
import type { ReportImage } from "./report-image";
import { formatReportMessage } from "./page-report";
import {
  type ReportTchap,
  type SubmitReportDeps,
  submitReport,
} from "./submit-report";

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

const IMAGE: ReportImage = {
  bytes: new Uint8Array([1, 2, 3]),
  contentType: "image/png",
  width: 800,
  height: 1200,
};

const TARGET = { notebookId: "CC_A", page: 3 };

const UPLOADED = {
  image: IMAGE,
  filename: "CC_A-page-3.png",
  url: "mxc://matrix.test/page",
};

function setup(
  overrides: Partial<SubmitReportDeps> = {},
  tchapOverrides: Partial<ReportTchap> = {},
) {
  const send = vi.fn<ReportTchap["send"]>(() =>
    Promise.resolve("$signalement"),
  );
  const addHideButton = vi.fn<ReportTchap["addHideButton"]>(() =>
    Promise.resolve(),
  );
  const uploadImage = vi.fn<ReportTchap["uploadImage"]>(() =>
    Promise.resolve("mxc://matrix.test/page"),
  );
  const loadImage = vi.fn<SubmitReportDeps["loadImage"]>(() =>
    Promise.resolve(IMAGE),
  );
  const log = vi.fn<(line: string) => void>();
  const deps: SubmitReportDeps = {
    notebookExists: () => Promise.resolve(true),
    throttle: createThrottle(10_000),
    now: () => 0,
    origin: "https://site.test",
    tchap: { send, addHideButton, uploadImage, ...tchapOverrides },
    loadImage,
    log,
    ...overrides,
  };
  return { deps, send, addHideButton, uploadImage, loadImage, log };
}

describe("submitReport", () => {
  it("envoie l'image de la page avec le signalement en légende, puis son bouton", async () => {
    const { deps, send, addHideButton, uploadImage, loadImage, log } = setup();

    await expect(submitReport(REPORT, deps)).resolves.toEqual({
      status: "sent",
    });

    expect(loadImage).toHaveBeenCalledWith("CC_A", 3);
    expect(uploadImage).toHaveBeenCalledWith(IMAGE, "CC_A-page-3.png");
    expect(send).toHaveBeenCalledWith(
      formatReportMessage(
        { ...TARGET, reason: "image", comment: "Floue." },
        "https://site.test/notebooks/CC_A#page-3",
      ),
      TARGET,
      UPLOADED,
    );
    expect(addHideButton).toHaveBeenCalledWith("$signalement");
    expect(log).not.toHaveBeenCalled();
  });

  it("répond sent et journalise quand le bouton échoue", async () => {
    const { deps, log } = setup(
      {},
      { addHideButton: () => Promise.reject(new Error("Tchap en 429")) },
    );

    await expect(submitReport(REPORT, deps)).resolves.toEqual({
      status: "sent",
    });
    expect(log.mock.calls.map(([line]): unknown => JSON.parse(line))).toEqual([
      { event: "report.button-failed", error: "Tchap en 429" },
    ]);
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
    const { deps, log } = setup({ tchap: undefined });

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
    const { deps, addHideButton, log } = setup(
      {},
      { send: () => Promise.reject(new Error("Tchap en 500")) },
    );

    await expect(submitReport(REPORT, deps)).resolves.toEqual({
      status: "failed",
    });
    expect(log.mock.calls.map(([line]): unknown => JSON.parse(line))).toEqual([
      { event: "report.failed", error: "Tchap en 500" },
    ]);
    expect(addHideButton).not.toHaveBeenCalled();
  });

  it("nomme l'image en .jpg pour un JPEG", async () => {
    const { deps, uploadImage } = setup({
      loadImage: () => Promise.resolve({ ...IMAGE, contentType: "image/jpeg" }),
    });

    await submitReport(REPORT, deps);

    expect(uploadImage).toHaveBeenCalledWith(
      { ...IMAGE, contentType: "image/jpeg" },
      "CC_A-page-3.jpg",
    );
  });

  it("envoie le signalement sans image et journalise quand l'image manque", async () => {
    const { deps, send, uploadImage, log } = setup({
      loadImage: () => Promise.resolve(undefined),
    });

    await expect(submitReport(REPORT, deps)).resolves.toEqual({
      status: "sent",
    });
    expect(uploadImage).not.toHaveBeenCalled();
    expect(send).toHaveBeenCalledWith(expect.anything(), TARGET, undefined);
    expect(log.mock.calls.map(([line]): unknown => JSON.parse(line))).toEqual([
      { event: "report.image-failed", reason: "missing" },
    ]);
  });

  it("envoie le signalement sans image quand la lecture de l'image échoue", async () => {
    const { deps, send, log } = setup({
      loadImage: () => Promise.reject(new Error("bucket indisponible")),
    });

    await expect(submitReport(REPORT, deps)).resolves.toEqual({
      status: "sent",
    });
    expect(send).toHaveBeenCalledWith(expect.anything(), TARGET, undefined);
    expect(log.mock.calls.map(([line]): unknown => JSON.parse(line))).toEqual([
      { event: "report.image-failed", error: "bucket indisponible" },
    ]);
  });

  it("envoie le signalement sans image quand le dépôt de l'image échoue", async () => {
    const { deps, send, log } = setup(
      {},
      { uploadImage: () => Promise.reject(new Error("Tchap en 413")) },
    );

    await expect(submitReport(REPORT, deps)).resolves.toEqual({
      status: "sent",
    });
    expect(send).toHaveBeenCalledWith(expect.anything(), TARGET, undefined);
    expect(log.mock.calls.map(([line]): unknown => JSON.parse(line))).toEqual([
      { event: "report.image-failed", error: "Tchap en 413" },
    ]);
  });
});
