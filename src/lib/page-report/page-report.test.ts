import { describe, expect, it } from "vitest";
import {
  type PageReport,
  formatReportMessage,
  isReportId,
  parsePageReport,
  parseReportTarget,
} from "./page-report";

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.append(name, value);
  return data;
}

const VALID = { notebook: "CC_A", page: "3", reason: "image", comment: "" };

describe("parseReportTarget", () => {
  it("lit le cahier et la page, première valeur d'une liste", () => {
    expect(parseReportTarget(" CC_A ", "3")).toEqual({
      notebookId: "CC_A",
      page: 3,
    });
    expect(parseReportTarget(["CC_B", "CC_C"], ["12", "1"])).toEqual({
      notebookId: "CC_B",
      page: 12,
    });
  });

  it.each([
    [undefined, "3"],
    ["CC_A", undefined],
    ["", "3"],
    ["   ", "3"],
    ["x".repeat(201), "3"],
    ["CC_A", "0"],
    ["CC_A", "-1"],
    ["CC_A", "2.5"],
    ["CC_A", "1e3"],
    ["CC_A", "1234567"],
  ])("refuse le cahier %j et la page %j", (notebook, page) => {
    expect(parseReportTarget(notebook, page)).toBeUndefined();
  });
});

describe("parsePageReport", () => {
  it("lit un signalement complet et rogne le commentaire", () => {
    expect(
      parsePageReport(form({ ...VALID, comment: "  Page floue.  " })),
    ).toEqual({
      notebookId: "CC_A",
      page: 3,
      reason: "image",
      comment: "Page floue.",
    });
  });

  it("accepte un commentaire absent ou de 1000 caractères", () => {
    const withoutComment = { notebook: "CC_A", page: "3", reason: "image" };
    expect(parsePageReport(form(withoutComment))?.comment).toBe("");
    expect(
      parsePageReport(form({ ...VALID, comment: "a".repeat(1000) }))?.comment,
    ).toHaveLength(1000);
  });

  it.each([
    ["sans cahier", { ...VALID, notebook: "" }],
    ["sans page", { ...VALID, page: "" }],
    ["sans motif", { ...VALID, reason: "" }],
    ["motif inconnu", { ...VALID, reason: "autre" }],
    ["commentaire trop long", { ...VALID, comment: "a".repeat(1001) }],
  ])("refuse un signalement %s", (_case, fields) => {
    expect(parsePageReport(form(fields))).toBeUndefined();
  });

  it("refuse un fichier à la place du commentaire", () => {
    const data = form({ ...VALID });
    data.set("comment", new File(["x"], "x.txt"));
    expect(parsePageReport(data)).toBeUndefined();
  });
});

describe("formatReportMessage", () => {
  const report: PageReport = {
    notebookId: "CC_A",
    page: 3,
    reason: "transcription",
    comment: "",
  };
  const url = "https://site.test/notebooks/CC_A#page-3";

  it("écrit le motif, la page, son lien et la consigne du bouton", () => {
    expect(formatReportMessage(report, url)).toEqual({
      text: [
        "Signalement : La transcription ne correspond pas à la page manuscrite",
        "Cahier CC_A, page 3",
        url,
        "",
        "Cliquez sous ce message sur « Masquer la page » pour retirer cette page du site, ou sur « Laisser en ligne » si elle ne pose pas de problème.",
      ].join("\n"),
      html:
        "<p><strong>🚩 Signalement : La transcription ne correspond pas à la page manuscrite</strong></p>" +
        '<p>Cahier <code>CC_A</code>, page 3 · <a href="https://site.test/notebooks/CC_A#page-3">voir la page</a></p>' +
        "<p><em>Cliquez sous ce message sur « Masquer la page » pour retirer cette page du site, ou sur « Laisser en ligne » si elle ne pose pas de problème.</em></p>",
    });
  });

  it("cite le commentaire, échappé, avant la consigne", () => {
    const message = formatReportMessage(
      {
        ...report,
        reason: "content",
        comment: 'Nom <b>visible</b> & "lisible"\nici.',
      },
      url,
    );
    expect(message.text).toBe(
      [
        "Signalement : Ce contenu ne devrait pas être publié",
        "Cahier CC_A, page 3",
        url,
        "",
        'Commentaire : Nom <b>visible</b> & "lisible"\nici.',
        "",
        "Cliquez sous ce message sur « Masquer la page » pour retirer cette page du site, ou sur « Laisser en ligne » si elle ne pose pas de problème.",
      ].join("\n"),
    );
    expect(message.html).toContain(
      "<blockquote>Nom &lt;b&gt;visible&lt;/b&gt; &amp; &quot;lisible&quot;<br>ici.</blockquote><p><em>",
    );
  });
});

describe("isReportId", () => {
  it.each([
    ["0b6c1f0e-3c1a-4d2b-9e8f-1a2b3c4d5e6f", true],
    ["0B6C1F0E-3C1A-4D2B-9E8F-1A2B3C4D5E6F", true],
    ["0b6c1f0e3c1a4d2b9e8f1a2b3c4d5e6f", false],
    ["CC_A", false],
    [42, false],
  ])("%j : %s", (value, expected) => {
    expect(isReportId(value)).toBe(expected);
  });
});
