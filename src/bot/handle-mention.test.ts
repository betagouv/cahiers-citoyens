import { describe, expect, it } from "vitest";
import type { FetchedEvent } from "../lib/tchap-account";
import {
  LOOKUP_FAILED_REPLY,
  NOT_A_REPORT_REPLY,
  handleMention,
} from "./handle-mention";
import { previewContent, threadReply } from "./page-action";
import { BOT, ROOM, fakeDeps } from "./test-bot-deps";

const PREVIEW = {
  kind: "preview",
  command: "hide",
  roomId: ROOM,
  inReplyTo: "$q",
  threadRootId: "$racine",
  sender: "@alice:matrix.test",
} as const;

function root(content: Record<string, unknown>, sender = BOT): FetchedEvent {
  return {
    eventId: "$racine",
    sender,
    sentAt: new Date(0),
    content: { msgtype: "m.text", body: "Signalement : x", ...content },
  };
}

const REPORT = root({
  "fr.gouv.cahiers-citoyens.report": { notebook_id: "CC_A", page: 3 },
});

describe("handleMention", () => {
  it("relit la racine du fil et propose l'action sur la page signalée", async () => {
    const deps = fakeDeps("s1", [], { $racine: REPORT });

    await handleMention(PREVIEW, BOT, deps);

    expect(deps.trace).toEqual([
      ["react", ROOM, "$q", "👀", "react-$q"],
      ["typing", ROOM, BOT, true],
      ["fetch", ROOM, "$racine"],
      [
        "send",
        ROOM,
        previewContent(
          {
            kind: "hide",
            notebookId: "CC_A",
            page: 3,
            requestedBy: "@alice:matrix.test",
          },
          "$racine",
          "$q",
        ),
        "reply-$q",
      ],
      ["typing", ROOM, BOT, false],
      [
        "audit",
        {
          matrixUser: "@alice:matrix.test",
          room: ROOM,
          tool: "mention",
          params: {
            eventId: "$q",
            command: "hide",
            notebookId: "CC_A",
            page: "3",
          },
          outcome: "previewed",
        },
      ],
    ]);
  });

  it("lit la page dans le texte d'un signalement d'avant la clé", async () => {
    const deps = fakeDeps("s1", [], {
      $racine: root({
        body: "Signalement : x\nCahier CC_B, page 7\nhttps://site.test",
      }),
    });

    await handleMention({ ...PREVIEW, command: "show" }, BOT, deps);

    expect(deps.recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        params: {
          eventId: "$q",
          command: "show",
          notebookId: "CC_B",
          page: "7",
        },
        outcome: "previewed",
      }),
    );
  });

  it("répond qu'il n'y a pas de signalement quand la racine n'en est pas un", async () => {
    const deps = fakeDeps("s1", [], {
      $racine: root({}, "@alice:matrix.test"),
    });

    await handleMention(PREVIEW, BOT, deps);

    expect(deps.send).toHaveBeenCalledWith(
      ROOM,
      threadReply(NOT_A_REPORT_REPLY, "$racine", "$q"),
      "reply-$q",
    );
    expect(NOT_A_REPORT_REPLY).toBe(
      "Je ne trouve pas de signalement en tête de ce fil.",
    );
    expect(deps.recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        params: { eventId: "$q" },
        outcome: "not-a-report",
      }),
    );
  });

  it("le dit dans le fil quand la racine ne peut pas être relue", async () => {
    const deps = fakeDeps("s1", []);

    await handleMention(PREVIEW, BOT, deps);

    expect(deps.trace.slice(3)).toEqual([
      ["log", { event: "bot.lookup-failed", error: "Tchap en 404" }],
      [
        "send",
        ROOM,
        threadReply(LOOKUP_FAILED_REPLY, "$racine", "$q"),
        "reply-$q",
      ],
      ["typing", ROOM, BOT, false],
      [
        "audit",
        expect.objectContaining({
          params: { eventId: "$q", error: "Tchap en 404" },
          outcome: "failed",
        }),
      ],
    ]);
  });

  it("inscrit un aperçu qui n'a pas pu partir comme un échec", async () => {
    const deps = fakeDeps("s1", [], { $racine: REPORT });
    deps.send = async () => {
      throw new Error("Tchap en 403");
    };

    await handleMention(PREVIEW, BOT, deps);

    expect(deps.recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        params: {
          eventId: "$q",
          command: "hide",
          notebookId: "CC_A",
          page: "3",
          error: "Tchap en 403",
        },
        outcome: "failed",
      }),
    );
  });
});
