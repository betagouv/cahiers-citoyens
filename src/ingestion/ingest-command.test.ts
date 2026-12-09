import { describe, expect, it } from "vitest";
import { parseIngestCommand } from "./ingest-command";

const USAGE =
  "usage : ingest [run] | ingest withdraw <id_cahier> --reason <motif> | ingest hide-page <id_cahier> <page> | ingest show-page <id_cahier> <page>";

describe("parseIngestCommand", () => {
  it("lance run sans argument ou avec run", () => {
    expect(parseIngestCommand([])).toEqual({ kind: "run" });
    expect(parseIngestCommand(["run"])).toEqual({ kind: "run" });
  });

  it("lit le cahier et le motif d'un retrait", () => {
    expect(
      parseIngestCommand(["withdraw", "CC_1", "--reason", "sensitive_content"]),
    ).toEqual({ kind: "withdraw", id: "CC_1", reason: "sensitive_content" });
  });

  it("lit le cahier et la page à masquer ou remettre en ligne", () => {
    expect(parseIngestCommand(["hide-page", "CC_1", "3"])).toEqual({
      kind: "hide-page",
      id: "CC_1",
      page: 3,
    });
    expect(parseIngestCommand(["show-page", "CC_1", "12"])).toEqual({
      kind: "show-page",
      id: "CC_1",
      page: 12,
    });
  });

  it("exige un motif connu", () => {
    expect(() => parseIngestCommand(["withdraw", "CC_1"])).toThrow(
      "--reason est obligatoire (not_publishable, sensitive_content, source_correction, other)",
    );
    expect(() =>
      parseIngestCommand(["withdraw", "CC_1", "--reason", "spam"]),
    ).toThrow(
      "--reason inconnu : spam (attendu : not_publishable, sensitive_content, source_correction, other)",
    );
  });

  it("refuse toute autre forme", () => {
    for (const args of [
      ["run", "x"],
      ["run", "--reason", "other"],
      ["withdraw"],
      ["withdraw", "a", "b", "--reason", "other"],
      ["publish"],
      ["hide-page", "CC_1"],
      ["hide-page", "CC_1", "0"],
      ["hide-page", "CC_1", "2.5"],
      ["show-page", "CC_1", "3", "4"],
      ["show-page", "CC_1", "3", "--reason", "other"],
    ]) {
      expect(() => parseIngestCommand(args)).toThrow(USAGE);
    }
    expect(() => parseIngestCommand(["--force"])).toThrow("Unknown option");
  });
});
