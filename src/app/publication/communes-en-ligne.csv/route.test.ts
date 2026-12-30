import { describe, expect, it, vi } from "vitest";
import { GET } from "./route";

vi.mock("next/server", () => ({ connection: async () => undefined }));

const db = vi.hoisted(() => ({ fail: false }));

vi.mock("@/lib/online-municipalities", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  listOnlineMunicipalities: async () => {
    if (db.fail) throw new Error("base injoignable");
    return [
      {
        inseeCode: "25056",
        name: "Besançon",
        departmentCode: "25",
        departmentName: "Doubs",
        notebookCount: 18,
      },
    ];
  },
}));

describe("GET /publication/communes-en-ligne.csv", () => {
  it("télécharge la liste des communes en CSV", async () => {
    const response = await GET();

    expect(response.headers.get("Content-Type")).toBe(
      "text/csv; charset=utf-8",
    );
    expect(response.headers.get("Content-Disposition")).toBe(
      'attachment; filename="communes-cahiers-en-ligne.csv"',
    );
    expect(await response.text()).toContain("Besançon;25056;Doubs;25;18");
  });

  it("répond 503 sans base", async () => {
    db.fail = true;
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const response = await GET();

      expect(response.status).toBe(503);
      expect(log).toHaveBeenCalledOnce();
    } finally {
      db.fail = false;
      log.mockRestore();
    }
  });
});
