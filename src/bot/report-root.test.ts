import { describe, expect, it } from "vitest";
import type { FetchedEvent } from "../lib/tchap-account";
import { parseReportMessage, parseReportRoot } from "./report-root";

const BOT = "@bot:matrix.test";
const LEGACY_BODY = [
  "Signalement : L’image est illisible",
  "Cahier CC_A, page 3",
  "https://site.test/notebooks/CC_A#page-3",
].join("\n");

function root(content: Record<string, unknown>, sender = BOT): FetchedEvent {
  return {
    eventId: "$racine",
    sender,
    content: { msgtype: "m.text", body: LEGACY_BODY, ...content },
  };
}

function report(value: unknown): FetchedEvent {
  return root({ "fr.gouv.cahiers-citoyens.report": value });
}

describe("parseReportRoot", () => {
  it("lit la page dans la clé structurée du signalement", () => {
    expect(
      parseReportRoot(report({ notebook_id: "CC_B", page: 12 }), BOT),
    ).toEqual({
      eventId: "$racine",
      threadRootId: "$racine",
      target: { notebookId: "CC_B", page: 12 },
    });
  });

  it("lit la page dans le texte d'un signalement d'avant la clé", () => {
    expect(parseReportRoot(root({}), BOT)).toEqual({
      eventId: "$racine",
      threadRootId: "$racine",
      target: { notebookId: "CC_A", page: 3 },
    });
  });

  it("refuse un message qui n'est pas de l'assistant", () => {
    expect(
      parseReportRoot(root({}, "@alice:matrix.test"), BOT),
    ).toBeUndefined();
  });

  it.each<[string, unknown]>([
    ["sans identifiant", { page: 3 }],
    ["avec un identifiant vide", { notebook_id: "", page: 3 }],
    ["avec une page textuelle", { notebook_id: "CC_A", page: "3" }],
    ["avec une page nulle", { notebook_id: "CC_A", page: 0 }],
    ["avec une page décimale", { notebook_id: "CC_A", page: 1.5 }],
  ])("refuse une clé structurée %s", (_case, value) => {
    expect(parseReportRoot(report(value), BOT)).toBeUndefined();
  });

  it.each<[string, unknown]>([
    ["sans texte", undefined],
    ["qui n'est pas un signalement", "Cahier CC_A, page 3"],
    ["sans ligne de page", "Signalement : L’image est illisible"],
    ["à la page 0", "Signalement : x\nCahier CC_A, page 0"],
  ])("refuse un ancien message %s", (_case, body) => {
    expect(parseReportRoot(root({ body }), BOT)).toBeUndefined();
  });
});

describe("parseReportMessage", () => {
  it("rattache une réponse de l'assistant au fil de son signalement", () => {
    const reply: FetchedEvent = {
      eventId: "$reponse",
      sender: BOT,
      content: {
        msgtype: "m.text",
        body: "Page 3 du cahier CC_A masquée.",
        "m.relates_to": { rel_type: "m.thread", event_id: "$racine" },
        "fr.gouv.cahiers-citoyens.report": { notebook_id: "CC_A", page: 3 },
      },
    };

    expect(parseReportMessage(reply, BOT)).toEqual({
      eventId: "$reponse",
      threadRootId: "$racine",
      target: { notebookId: "CC_A", page: 3 },
    });
  });

  it.each<[string, unknown]>([
    ["sans relation", undefined],
    ["en réponse simple", { "m.in_reply_to": { event_id: "$autre" } }],
    ["à la racine mal typée", { rel_type: "m.thread", event_id: 3 }],
  ])("prend le message pour racine %s", (_case, relation) => {
    const event = report({ notebook_id: "CC_A", page: 3 });

    expect(
      parseReportMessage(
        { ...event, content: { ...event.content, "m.relates_to": relation } },
        BOT,
      )?.threadRootId,
    ).toBe("$racine");
  });

  it("lit le signalement en base, et ignore un identifiant mal formé", () => {
    const id = "0b6c1f0e-3c1a-4d2b-9e8f-1a2b3c4d5e6f";

    expect(
      parseReportMessage(
        report({ notebook_id: "CC_A", page: 3, report_id: id }),
        BOT,
      ),
    ).toEqual({
      eventId: "$racine",
      threadRootId: "$racine",
      target: { notebookId: "CC_A", page: 3 },
      reportId: id,
    });
    expect(
      parseReportMessage(
        report({ notebook_id: "CC_A", page: 3, report_id: "CC_A" }),
        BOT,
      ),
    ).not.toHaveProperty("reportId");
  });

  it("refuse un signalement d'avant la clé structurée", () => {
    expect(parseReportMessage(root({}), BOT)).toBeUndefined();
  });

  it("refuse un message qui n'est pas de l'assistant", () => {
    expect(
      parseReportMessage(
        {
          ...report({ notebook_id: "CC_A", page: 3 }),
          sender: "@alice:matrix.test",
        },
        BOT,
      ),
    ).toBeUndefined();
  });
});
