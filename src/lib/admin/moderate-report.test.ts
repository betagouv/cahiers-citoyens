import { beforeEach, describe, expect, it, vi } from "vitest";
import { createDatabase } from "../../db/client";
import { hidePage, showPage } from "../../ingestion/page-visibility";
import { setReportStatus } from "../page-report/report-store";
import { moderateReport, parseModeration } from "./moderate-report";

const fake = await vi.hoisted(async () => {
  const { createFakePostgres } = await import("../../test/fake-postgres");
  return createFakePostgres();
});
vi.mock("postgres", () => ({ default: fake.connect }));
vi.mock("../../ingestion/page-visibility", () => ({
  hidePage: vi.fn(),
  showPage: vi.fn(),
}));
vi.mock("../page-report/report-store", () => ({ setReportStatus: vi.fn() }));

const db = createDatabase("postgres://test/app");
const ID = "0b6c1f0e-3c1a-4d2b-9e8f-1a2b3c4d5e6f";
const NOW = new Date("2026-12-09T10:00:00Z");

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

beforeEach(() => {
  fake.reset();
  vi.mocked(hidePage).mockReset();
  vi.mocked(showPage).mockReset();
  vi.mocked(setReportStatus).mockReset();
});

describe("parseModeration", () => {
  it("lit le signalement et l'action", () => {
    expect(
      parseModeration(
        form({ reportId: ID, action: "hide", handledBy: "page-admin" }),
      ),
    ).toEqual({
      reportId: ID,
      action: "hide",
    });
  });

  it.each([
    [{ reportId: "pas-un-uuid", action: "hide" }],
    [{ reportId: ID, action: "delete" }],
    [{ action: "keep" }],
  ])("refuse %j", (fields) => {
    expect(parseModeration(form(fields))).toBeUndefined();
  });
});

describe("moderateReport", () => {
  it("masque la page et règle le signalement", async () => {
    fake.reply([["CC_A", 3, "$evt"]]);
    vi.mocked(hidePage).mockResolvedValue("hidden");

    await expect(
      moderateReport(
        db,
        { reportId: ID, action: "hide", handledBy: "page-admin" },
        NOW,
      ),
    ).resolves.toEqual({
      result: "hidden",
      notebookId: "CC_A",
      page: 3,
      matrixEventId: "$evt",
    });
    expect(fake.queries).toEqual([
      {
        sql: 'select "notebook_id", "page", "matrix_event_id" from "reports" where "reports"."id" = $1',
        params: [ID],
      },
    ]);
    expect(hidePage).toHaveBeenCalledWith(db, "CC_A", 3, NOW);
    expect(setReportStatus).toHaveBeenCalledWith(
      db,
      { reportId: ID, status: "hidden", handledBy: "page-admin" },
      NOW,
    );
  });

  it("remet la page en ligne : signalement laissé en ligne", async () => {
    fake.reply([["CC_A", 3, "$evt"]]);
    vi.mocked(showPage).mockResolvedValue("shown");

    await expect(
      moderateReport(
        db,
        { reportId: ID, action: "show", handledBy: "page-admin" },
        NOW,
      ),
    ).resolves.toEqual({
      result: "shown",
      notebookId: "CC_A",
      page: 3,
      matrixEventId: "$evt",
    });
    expect(showPage).toHaveBeenCalledWith(db, "CC_A", 3);
    expect(setReportStatus).toHaveBeenCalledWith(
      db,
      { reportId: ID, status: "kept", handledBy: "page-admin" },
      NOW,
    );
  });

  it("laisse en ligne sans toucher la page", async () => {
    fake.reply([["CC_A", 3, "$evt"]]);

    await expect(
      moderateReport(
        db,
        { reportId: ID, action: "keep", handledBy: "page-admin" },
        NOW,
      ),
    ).resolves.toEqual({
      result: "kept",
      notebookId: "CC_A",
      page: 3,
      matrixEventId: "$evt",
    });
    expect(hidePage).not.toHaveBeenCalled();
    expect(showPage).not.toHaveBeenCalled();
    expect(setReportStatus).toHaveBeenCalledWith(
      db,
      { reportId: ID, status: "kept", handledBy: "page-admin" },
      NOW,
    );
  });

  it("garde le signalement ouvert si la page n'existe plus", async () => {
    fake.reply([["CC_A", 3, "$evt"]]);
    vi.mocked(hidePage).mockResolvedValue("not-found");

    await expect(
      moderateReport(
        db,
        { reportId: ID, action: "hide", handledBy: "page-admin" },
        NOW,
      ),
    ).resolves.toEqual({
      result: "not-found",
      notebookId: "CC_A",
      page: 3,
      matrixEventId: "$evt",
    });
    expect(setReportStatus).not.toHaveBeenCalled();
  });

  it("ne fait rien pour un signalement inconnu", async () => {
    await expect(
      moderateReport(
        db,
        { reportId: ID, action: "keep", handledBy: "page-admin" },
        NOW,
      ),
    ).resolves.toEqual({ result: "report-not-found" });
    expect(setReportStatus).not.toHaveBeenCalled();
  });
});
