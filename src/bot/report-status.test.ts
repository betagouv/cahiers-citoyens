import { describe, expect, it } from "vitest";
import type { FetchedEvent } from "../lib/tchap-account";
import type { PageRequest } from "./page-action";
import { reportEdit, statusLine } from "../lib/page-report/report-edit";
import { markReport } from "./report-status";
import { BOT, HANDLED_AT, ROOM, fakeDeps } from "./test-bot-deps";

const MODERATOR = "@modo:matrix.test";
const ID = "0b6c1f0e-3c1a-4d2b-9e8f-1a2b3c4d5e6f";

const REQUEST: PageRequest = {
  roomId: ROOM,
  kind: "hide",
  report: {
    eventId: "$resultat",
    threadRootId: "$signalement",
    target: { notebookId: "CC_A", page: 3 },
    reportId: ID,
  },
  inReplyTo: "$resultat",
  moderator: MODERATOR,
  txnIds: {
    reply: "button-$r",
    button: "button-react-$r",
    edit: "button-edit-$r",
  },
};

const ORIGINAL: FetchedEvent = {
  eventId: "$signalement",
  sender: BOT,
  content: {
    msgtype: "m.text",
    body: "Signalement : x",
    format: "org.matrix.custom.html",
    formatted_body: "<p>Signalement : x</p>",
    "fr.gouv.cahiers-citoyens.report": {
      notebook_id: "CC_A",
      page: 3,
      report_id: ID,
    },
  },
};

function audit(status: string, outcome: string) {
  return [
    "audit",
    {
      matrixUser: MODERATOR,
      room: ROOM,
      tool: "report_status",
      params: { reportId: ID, status },
      outcome,
      confirmedBy: MODERATOR,
    },
  ];
}

function editFor(status: "hidden" | "kept", name: string) {
  return reportEdit(
    ORIGINAL,
    REQUEST.report,
    statusLine(status, name, HANDLED_AT),
  );
}

describe("markReport", () => {
  it("inscrit la décision, puis l'affiche en tête du signalement d'origine", async () => {
    const deps = fakeDeps("s1", [], { $signalement: ORIGINAL });

    await markReport(REQUEST, "already-hidden", deps);

    expect(deps.trace).toEqual([
      ["status", { reportId: ID, status: "hidden", handledBy: MODERATOR }],
      audit("hidden", "updated"),
      ["fetch", ROOM, "$signalement"],
      ["name", MODERATOR],
      ["send", ROOM, editFor("hidden", "Camille Martin"), "button-edit-$r"],
    ]);
  });

  it.each([
    ["shown", "show"],
    ["kept", "keep"],
  ] as const)(
    "après %s, le signalement est laissé en ligne",
    async (result, kind) => {
      const deps = fakeDeps("s1", [], { $signalement: ORIGINAL });

      await markReport({ ...REQUEST, kind }, result, deps);

      expect(deps.setReportStatus).toHaveBeenCalledWith({
        reportId: ID,
        status: "kept",
        handledBy: MODERATOR,
      });
    },
  );

  it.each(["not-found", "failed"] as const)(
    "laisse le signalement ouvert après %s",
    async (result) => {
      const deps = fakeDeps("s1", []);

      await markReport(REQUEST, result, deps);

      expect(deps.trace).toEqual([]);
    },
  );

  it("ignore un signalement sans identifiant", async () => {
    const deps = fakeDeps("s1", []);

    await markReport(
      { ...REQUEST, report: { ...REQUEST.report, reportId: undefined } },
      "hidden",
      deps,
    );

    expect(deps.trace).toEqual([]);
  });

  it("ne modifie rien pour un signalement absent de la base", async () => {
    const deps = fakeDeps("s1", []);
    deps.setReportStatus = async () => ({ result: "not-found" });

    await markReport(REQUEST, "hidden", deps);

    expect(deps.trace).toEqual([audit("hidden", "not-found")]);
  });

  it("journalise l'échec de l'API sans modifier le message", async () => {
    const deps = fakeDeps("s1", []);
    deps.setReportStatus = async () => {
      throw new Error("API du site en 503");
    };

    await markReport(REQUEST, "hidden", deps);

    expect(deps.trace).toEqual([
      [
        "log",
        { event: "bot.report-status-failed", error: "API du site en 503" },
      ],
      audit("hidden", "failed"),
    ]);
  });

  it("nomme le modérateur par son identifiant sans profil lisible", async () => {
    const deps = fakeDeps("s1", [], { $signalement: ORIGINAL });
    deps.displayName = async () => {
      throw new Error("Tchap en 404");
    };

    await markReport(REQUEST, "hidden", deps);

    expect(deps.trace.slice(2)).toEqual([
      ["fetch", ROOM, "$signalement"],
      ["log", { event: "bot.lookup-failed", error: "Tchap en 404" }],
      ["send", ROOM, editFor("hidden", MODERATOR), "button-edit-$r"],
    ]);
  });

  it("journalise une modification impossible, sans réessayer", async () => {
    const deps = fakeDeps("s1", []);

    await markReport(REQUEST, "hidden", deps);

    expect(deps.trace.slice(2)).toEqual([
      ["fetch", ROOM, "$signalement"],
      ["log", { event: "bot.edit-failed", error: "Tchap en 404" }],
    ]);
  });

  it("ne modifie pas un message qui ne porte pas ce signalement", async () => {
    const deps = fakeDeps("s1", [], {
      $signalement: {
        ...ORIGINAL,
        content: { msgtype: "m.text", body: "Signalement : x" },
      },
    });

    await markReport(REQUEST, "hidden", deps);

    expect(deps.send).not.toHaveBeenCalled();
  });
});
