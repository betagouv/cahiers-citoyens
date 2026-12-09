import { describe, expect, it } from "vitest";
import type { FetchedEvent } from "../lib/tchap-account";
import { reportEdit, statusLine } from "./report-edit";
import type { ReportMessage } from "./report-root";

const ID = "0b6c1f0e-3c1a-4d2b-9e8f-1a2b3c4d5e6f";
const KEY = { notebook_id: "CC_A", page: 3, report_id: ID };
const LINE =
  "✅ Traité par Camille <Martin> le 9 décembre 2026 à 11:00 : page masquée";

const REPORT: ReportMessage = {
  eventId: "$signalement",
  threadRootId: "$signalement",
  target: { notebookId: "CC_A", page: 3 },
  reportId: ID,
};

const IMAGE: FetchedEvent = {
  eventId: "$signalement",
  sender: "@bot:matrix.test",
  content: {
    msgtype: "m.image",
    body: "Signalement : x",
    format: "org.matrix.custom.html",
    formatted_body: "<p>Signalement : x</p>",
    filename: "CC_A-page-3.png",
    url: "mxc://matrix.test/page",
    info: { mimetype: "image/png", size: 3, w: 800, h: 1200 },
    "fr.gouv.cahiers-citoyens.report": KEY,
  },
};

const NEW_TEXT = {
  body: `${LINE}\n\nSignalement : x`,
  format: "org.matrix.custom.html",
  formatted_body:
    "<p><strong>✅ Traité par Camille &lt;Martin&gt; le 9 décembre 2026 à 11:00 : page masquée</strong></p><p>Signalement : x</p>",
  "fr.gouv.cahiers-citoyens.report": KEY,
};

function edit(newContent: unknown) {
  return {
    msgtype: "m.text",
    body: `* ${NEW_TEXT.body}`,
    format: "org.matrix.custom.html",
    formatted_body: `* ${NEW_TEXT.formatted_body}`,
    "m.new_content": newContent,
    "m.relates_to": { rel_type: "m.replace", event_id: "$signalement" },
  };
}

describe("statusLine", () => {
  it.each([
    [
      "hidden",
      "✅ Traité par Camille Martin le 9 décembre 2026 à 11:00 : page masquée",
    ],
    [
      "kept",
      "✅ Traité par Camille Martin le 9 décembre 2026 à 11:00 : laissée en ligne",
    ],
  ] as const)("date la décision %s à l'heure de Paris", (status, line) => {
    expect(
      statusLine(status, "Camille Martin", new Date("2026-12-09T10:00:00Z")),
    ).toBe(line);
  });
});

describe("reportEdit", () => {
  it("garde l'image et son fichier, la ligne de statut en tête", () => {
    expect(reportEdit(IMAGE, REPORT, LINE)).toEqual(
      edit({
        msgtype: "m.image",
        ...NEW_TEXT,
        url: "mxc://matrix.test/page",
        info: { mimetype: "image/png", size: 3, w: 800, h: 1200 },
        filename: "CC_A-page-3.png",
      }),
    );
  });

  it("garde une image sans nom de fichier", () => {
    const content = { ...IMAGE.content, filename: undefined };

    expect(reportEdit({ ...IMAGE, content }, REPORT, LINE)).toEqual(
      edit({
        msgtype: "m.image",
        ...NEW_TEXT,
        url: "mxc://matrix.test/page",
        info: { mimetype: "image/png", size: 3, w: 800, h: 1200 },
      }),
    );
  });

  it("modifie un signalement en texte", () => {
    const text = {
      ...IMAGE,
      content: {
        msgtype: "m.text",
        body: "Signalement : x",
        format: "org.matrix.custom.html",
        formatted_body: "<p>Signalement : x</p>",
        "fr.gouv.cahiers-citoyens.report": KEY,
      },
    };

    expect(reportEdit(text, REPORT, LINE)).toEqual(
      edit({ msgtype: "m.text", ...NEW_TEXT }),
    );
  });

  it.each<[string, ReportMessage, Record<string, unknown>]>([
    ["sans signalement en base", { ...REPORT, reportId: undefined }, {}],
    [
      "d'un autre signalement",
      REPORT,
      { "fr.gouv.cahiers-citoyens.report": { ...KEY, report_id: "autre" } },
    ],
    ["sans page", REPORT, { "fr.gouv.cahiers-citoyens.report": undefined }],
    ["sans HTML", REPORT, { formatted_body: undefined }],
    ["sans texte", REPORT, { body: 1 }],
    ["d'un autre type", REPORT, { msgtype: "m.notice" }],
    ["sans adresse d'image", REPORT, { url: undefined }],
    ["sans informations d'image", REPORT, { info: undefined }],
    [
      "aux informations d'image incomplètes",
      REPORT,
      { info: { mimetype: "image/png", size: 3, w: 800 } },
    ],
    ["au type d'image absent", REPORT, { info: { size: 3, w: 800, h: 1 } }],
  ])("ne modifie pas un message %s", (_case, report, change) => {
    expect(
      reportEdit(
        { ...IMAGE, content: { ...IMAGE.content, ...change } },
        report,
        LINE,
      ),
    ).toBeUndefined();
  });
});
