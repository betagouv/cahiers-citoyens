import { describe, expect, it } from "vitest";
import { exportFileName, exportText } from "./export-text";

describe("exportText", () => {
  it("met chaque page sous son cahier et son numéro", () => {
    expect(
      exportText({
        placeLabel: "Pontarlier (25)",
        keyword: "",
        notebooks: [{ id: "CC_A", label: "Cahier 1" }],
        pages: [
          { notebookId: "CC_A", number: 1, text: "Premier texte" },
          { notebookId: "CC_B", number: 2, text: "" },
        ],
      }),
    ).toBe(
      [
        "Cahiers citoyens de Pontarlier (25)",
        "Transcription des pages manuscrites du Grand Débat national (2019).",
        "",
        "----",
        "",
        "Cahier 1, page 1 (CC_A)",
        "",
        "Premier texte",
        "",
        "----",
        "",
        "Cahier, page 2 (CC_B)",
        "",
        "(Aucun texte transcrit.)",
        "",
      ].join("\n"),
    );
  });

  it("rappelle le mot-clé", () => {
    expect(
      exportText({
        placeLabel: "Pontarlier (25)",
        keyword: "retraite",
        notebooks: [],
        pages: [],
      }),
    ).toContain("Pages qui contiennent « retraite ».\n");
  });
});

describe("exportFileName", () => {
  it("nomme le fichier d'après le code du lieu", () => {
    expect(exportFileName("25462")).toBe("cahiers-citoyens-25462.txt");
  });
});
