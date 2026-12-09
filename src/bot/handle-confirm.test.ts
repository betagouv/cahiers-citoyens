import { describe, expect, it } from "vitest";
import type { FetchedEvent } from "../lib/tchap-account";
import {
  ACTION_FAILED_REPLY,
  EXPIRED_REPLY,
  handleConfirm,
} from "./handle-confirm";
import { threadReply } from "./page-action";
import { BOT, NOW, ROOM, fakeDeps } from "./test-bot-deps";

const CONFIRM = {
  kind: "confirm",
  roomId: ROOM,
  reactionEventId: "$r",
  previewEventId: "$apercu",
  confirmedBy: "@modo:matrix.test",
} as const;

function preview(
  kind: "hide" | "show",
  sentAt = new Date(NOW.getTime() - 60_000),
): FetchedEvent {
  return {
    eventId: "$apercu",
    sender: BOT,
    sentAt,
    content: {
      msgtype: "m.text",
      body: "Masquer la page 3 du cahier CC_A ?",
      "m.relates_to": {
        rel_type: "m.thread",
        event_id: "$racine",
        is_falling_back: true,
        "m.in_reply_to": { event_id: "$q" },
      },
      "fr.gouv.cahiers-citoyens.action": {
        kind,
        notebook_id: "CC_A",
        page: 3,
        requested_by: "@alice:matrix.test",
      },
    },
  };
}

function audit(tool: string, outcome: string, extra = {}) {
  return [
    "audit",
    {
      matrixUser: "@alice:matrix.test",
      room: ROOM,
      tool,
      params: {
        notebookId: "CC_A",
        page: "3",
        previewEventId: "$apercu",
        ...extra,
      },
      outcome,
      confirmedBy: "@modo:matrix.test",
    },
  ];
}

describe("handleConfirm", () => {
  it("masque la page de l'aperçu confirmé et le dit dans le fil", async () => {
    const deps = fakeDeps("s1", [], { $apercu: preview("hide") });

    await handleConfirm(CONFIRM, BOT, deps);

    expect(deps.trace).toEqual([
      ["fetch", ROOM, "$apercu"],
      ["typing", ROOM, BOT, true],
      ["hide", "CC_A", 3],
      [
        "send",
        ROOM,
        threadReply("Page 3 du cahier CC_A masquée.", "$racine", "$apercu"),
        "confirm-$r",
      ],
      ["typing", ROOM, BOT, false],
      audit("hide_page", "hidden"),
    ]);
  });

  it("remet en ligne la page d'un aperçu de remise en ligne", async () => {
    const deps = fakeDeps("s1", [], { $apercu: preview("show") });

    await handleConfirm(CONFIRM, BOT, deps);

    expect(deps.trace.slice(2)).toEqual([
      ["show", "CC_A", 3],
      [
        "send",
        ROOM,
        threadReply(
          "Page 3 du cahier CC_A remise en ligne.",
          "$racine",
          "$apercu",
        ),
        "confirm-$r",
      ],
      ["typing", ROOM, BOT, false],
      audit("show_page", "shown"),
    ]);
  });

  it("ignore sans répondre un ✅ posé sur un autre message", async () => {
    const deps = fakeDeps("s1", [], {
      $apercu: { ...preview("hide"), sender: "@alice:matrix.test" },
    });

    await handleConfirm(CONFIRM, BOT, deps);

    expect(deps.trace).toEqual([["fetch", ROOM, "$apercu"]]);
  });

  it("journalise un message illisible sans répondre", async () => {
    const deps = fakeDeps("s1", []);

    await handleConfirm(CONFIRM, BOT, deps);

    expect(deps.trace).toEqual([
      ["fetch", ROOM, "$apercu"],
      ["log", { event: "bot.lookup-failed", error: "Tchap en 404" }],
    ]);
  });

  it("refuse un aperçu de plus de 24 h", async () => {
    const deps = fakeDeps("s1", [], {
      $apercu: preview("hide", new Date(NOW.getTime() - 24 * 3_600_000 - 1)),
    });

    await handleConfirm(CONFIRM, BOT, deps);

    expect(deps.hidePage).not.toHaveBeenCalled();
    expect(deps.trace.slice(2)).toEqual([
      [
        "send",
        ROOM,
        threadReply(EXPIRED_REPLY, "$racine", "$apercu"),
        "confirm-$r",
      ],
      ["typing", ROOM, BOT, false],
      audit("hide_page", "expired"),
    ]);
    expect(EXPIRED_REPLY).toBe("Cette demande a expiré, refaites-la.");
  });

  it("le dit dans le fil quand la base refuse", async () => {
    const deps = fakeDeps("s1", [], { $apercu: preview("hide") });
    deps.hidePage = async () => {
      throw new Error("base indisponible");
    };

    await handleConfirm(CONFIRM, BOT, deps);

    expect(deps.trace.slice(2)).toEqual([
      ["log", { event: "bot.action-failed", error: "base indisponible" }],
      [
        "send",
        ROOM,
        threadReply(ACTION_FAILED_REPLY, "$racine", "$apercu"),
        "confirm-$r",
      ],
      ["typing", ROOM, BOT, false],
      audit("hide_page", "failed"),
    ]);
  });

  it("garde le résultat au journal quand la réponse ne part pas", async () => {
    const deps = fakeDeps("s1", [], { $apercu: preview("hide") });
    deps.send = async () => {
      throw new Error("Tchap en 403");
    };

    await handleConfirm(CONFIRM, BOT, deps);

    expect(deps.trace.slice(-1)).toEqual([
      audit("hide_page", "hidden", { replyError: "Tchap en 403" }),
    ]);
  });
});
