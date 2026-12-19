import { describe, expect, it } from "vitest";
import type { FetchedEvent } from "../lib/tchap-account";
import {
  LOOKUP_FAILED_REPLY,
  NOT_A_REPORT_REPLY,
  handleMention,
} from "./handle-mention";
import type { FormattedText } from "./markdown-message";
import { mentionReply } from "./mention-replies";
import { threadReply } from "../lib/page-report/action-reply";
import { BOT, ROOM, fakeDeps } from "./test-bot-deps";

const MODERATOR = "@modo:matrix.test";

const COMMAND = {
  kind: "command",
  command: "hide",
  roomId: ROOM,
  inReplyTo: "$q",
  threadRootId: "$racine",
  sender: MODERATOR,
} as const;

function root(content: Record<string, unknown>, sender = BOT): FetchedEvent {
  return {
    eventId: "$racine",
    sender,
    content: { msgtype: "m.text", body: "Signalement : x", ...content },
  };
}

const REPORT = root({
  "fr.gouv.cahiers-citoyens.report": { notebook_id: "CC_A", page: 3 },
});

function fixedReply(message: FormattedText) {
  return { ...threadReply(message.body, "$racine", "$q"), ...message };
}

describe("handleMention", () => {
  it("donne l'aide en saluant par le prénom, dans le fil", async () => {
    const deps = fakeDeps("s1", []);

    await handleMention(
      { ...COMMAND, kind: "reply", reply: "help" },
      BOT,
      deps,
    );

    expect(deps.trace).toEqual([
      ["react", ROOM, "$q", "👀", "react-$q"],
      ["typing", ROOM, BOT, true],
      ["name", MODERATOR],
      ["send", ROOM, fixedReply(mentionReply("help", "Camille")), "reply-$q"],
      [
        "audit",
        {
          matrixUser: MODERATOR,
          room: ROOM,
          tool: "mention",
          params: { eventId: "$q" },
          outcome: "replied",
        },
      ],
      ["typing", ROOM, BOT, false],
    ]);
  });

  it("masque la page du signalement en tête du fil, sans aperçu", async () => {
    const deps = fakeDeps("s1", [], { $racine: REPORT });

    await handleMention(COMMAND, BOT, deps);

    expect(deps.trace).toEqual([
      ["react", ROOM, "$q", "👀", "react-$q"],
      ["typing", ROOM, BOT, true],
      ["fetch", ROOM, "$racine"],
      ["hide", "CC_A", 3],
      [
        "send",
        ROOM,
        {
          ...threadReply(
            "Page 3 du cahier CC_A masquée. Pour l’annuler, cliquez sur « Remettre en ligne » sous ce message.",
            "$racine",
            "$q",
          ),
          "fr.gouv.cahiers-citoyens.report": { notebook_id: "CC_A", page: 3 },
        },
        "reply-$q",
      ],
      ["react", ROOM, "$sent-reply-$q", "Remettre en ligne", "reply-react-$q"],
      [
        "audit",
        {
          matrixUser: MODERATOR,
          room: ROOM,
          tool: "hide_page",
          params: { notebookId: "CC_A", page: "3", targetEventId: "$racine" },
          outcome: "hidden",
          confirmedBy: MODERATOR,
        },
      ],
      ["typing", ROOM, BOT, false],
    ]);
  });

  it("lit la page dans le texte d'un signalement d'avant la clé", async () => {
    const deps = fakeDeps("s1", [], {
      $racine: root({
        body: "Signalement : x\nCahier CC_B, page 7\nhttps://site.test",
      }),
    });

    await handleMention({ ...COMMAND, command: "show" }, BOT, deps);

    expect(deps.showPage).toHaveBeenCalledWith("CC_B", 7);
    expect(deps.react).toHaveBeenLastCalledWith(
      ROOM,
      "$sent-reply-$q",
      "Masquer la page",
      "reply-react-$q",
    );
  });

  it("répond qu'il n'y a pas de signalement quand la racine n'en est pas un", async () => {
    const deps = fakeDeps("s1", [], {
      $racine: root({}, "@alice:matrix.test"),
    });

    await handleMention(COMMAND, BOT, deps);

    expect(deps.send).toHaveBeenCalledWith(
      ROOM,
      fixedReply(NOT_A_REPORT_REPLY),
      "reply-$q",
    );
    expect(NOT_A_REPORT_REPLY.body).toBe(
      "Je ne trouve pas de signalement en tête de ce fil.",
    );
    expect(deps.hidePage).not.toHaveBeenCalled();
    expect(deps.recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        tool: "mention",
        params: { eventId: "$q" },
        outcome: "not-a-report",
      }),
    );
  });

  it("le dit dans le fil quand la racine ne peut pas être relue", async () => {
    const deps = fakeDeps("s1", []);

    await handleMention(COMMAND, BOT, deps);

    expect(deps.trace.slice(3)).toEqual([
      ["log", { event: "bot.lookup-failed", error: "Tchap en 404" }],
      ["send", ROOM, fixedReply(LOOKUP_FAILED_REPLY), "reply-$q"],
      [
        "audit",
        expect.objectContaining({
          params: { eventId: "$q", error: "Tchap en 404" },
          outcome: "failed",
        }),
      ],
      ["typing", ROOM, BOT, false],
    ]);
    expect(LOOKUP_FAILED_REPLY.body).toBe(
      "Je n’arrive pas à relire le signalement en tête de ce fil.\n\nRéessayez dans un moment.",
    );
  });

  it("donne l'aide sans prénom si le nom affiché ne se lit pas", async () => {
    const deps = fakeDeps("s1", []);
    deps.displayName = async () => {
      throw new Error("Tchap en 404");
    };

    await handleMention(
      { ...COMMAND, kind: "reply", reply: "help" },
      BOT,
      deps,
    );

    expect(deps.trace.slice(2, 4)).toEqual([
      ["log", { event: "bot.lookup-failed", error: "Tchap en 404" }],
      ["send", ROOM, fixedReply(mentionReply("help", undefined)), "reply-$q"],
    ]);
  });

  it("ne cherche pas le prénom pour une autre réponse fixe", async () => {
    const deps = fakeDeps("s1", []);

    await handleMention(
      { ...COMMAND, kind: "reply", reply: "not-a-moderator" },
      BOT,
      deps,
    );

    expect(deps.trace[2]).toEqual([
      "send",
      ROOM,
      fixedReply(mentionReply("not-a-moderator", undefined)),
      "reply-$q",
    ]);
  });

  it("inscrit une réponse qui n'a pas pu partir comme un échec", async () => {
    const deps = fakeDeps("s1", []);
    deps.send = async () => {
      throw new Error("Tchap en 403");
    };

    await handleMention(
      { ...COMMAND, kind: "reply", reply: "outside-thread" },
      BOT,
      deps,
    );

    expect(deps.recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        params: { eventId: "$q", error: "Tchap en 403" },
        outcome: "failed",
      }),
    );
  });
});
