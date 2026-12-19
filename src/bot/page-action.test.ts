import { describe, expect, it } from "vitest";
import {
  ACTION_FAILED_REPLY,
  conversationReply,
  resultText,
  threadReply,
  undoButton,
} from "../lib/page-report/action-reply";
import { type PageRequest, applyPageAction } from "./page-action";
import { ROOM, fakeDeps } from "./test-bot-deps";

const MODERATOR = "@modo:matrix.test";

const REQUEST: PageRequest = {
  roomId: ROOM,
  kind: "hide",
  report: {
    eventId: "$cible",
    threadRootId: "$racine",
    target: { notebookId: "CC_A", page: 3 },
  },
  inReplyTo: "$cible",
  moderator: MODERATOR,
  txnIds: {
    reply: "button-$r",
    button: "button-react-$r",
    edit: "button-edit-$r",
  },
};

function reply(text: string) {
  return {
    ...threadReply(text, "$racine", "$cible"),
    "fr.gouv.cahiers-citoyens.report": { notebook_id: "CC_A", page: 3 },
  };
}

function audit(outcome: string, extra = {}) {
  return [
    "audit",
    {
      matrixUser: MODERATOR,
      room: ROOM,
      tool: "hide_page",
      params: {
        notebookId: "CC_A",
        page: "3",
        targetEventId: "$cible",
        ...extra,
      },
      outcome,
      confirmedBy: MODERATOR,
    },
  ];
}

describe("conversationReply", () => {
  it("répond dans le fil quand il y en a un", () => {
    expect(conversationReply("12 cahiers.", "$racine", "$cible")).toEqual({
      msgtype: "m.text",
      body: "12 cahiers.",
      "m.relates_to": {
        rel_type: "m.thread",
        event_id: "$racine",
        is_falling_back: true,
        "m.in_reply_to": { event_id: "$cible" },
      },
    });
  });

  it("répond dans la conversation, sans fil ni citation, quand il n'y en a pas", () => {
    expect(conversationReply("12 cahiers.", undefined, "$cible")).toEqual({
      msgtype: "m.text",
      body: "12 cahiers.",
    });
  });
});

describe("resultText", () => {
  it.each([
    [
      "hidden",
      "Page 3 du cahier CC_A masquée. Pour l’annuler, cliquez sur « Remettre en ligne » sous ce message.",
    ],
    [
      "already-hidden",
      "La page 3 du cahier CC_A était déjà masquée. Pour la remettre en ligne, cliquez sur « Remettre en ligne » sous ce message.",
    ],
    [
      "shown",
      "Page 3 du cahier CC_A remise en ligne. Pour la masquer de nouveau, cliquez sur « Masquer la page » sous ce message.",
    ],
    [
      "already-visible",
      "La page 3 du cahier CC_A était déjà en ligne. Pour la masquer, cliquez sur « Masquer la page » sous ce message.",
    ],
    ["kept", "Signalement traité : page laissée en ligne."],
    ["not-found", "Cette page n’est plus en ligne."],
    ["failed", "La page n’a pas pu être modifiée. Réessayez dans un moment."],
  ] as const)("annonce le résultat %s", (result, text) => {
    expect(resultText({ notebookId: "CC_A", page: 3 }, result)).toBe(text);
  });
});

describe("undoButton", () => {
  it.each([
    ["hidden", "show"],
    ["already-hidden", "show"],
    ["shown", "hide"],
    ["already-visible", "hide"],
    ["kept", "hide"],
    ["not-found", undefined],
    ["failed", undefined],
  ] as const)("après %s, propose %s", (result, button) => {
    expect(undoButton(result)).toBe(button);
  });
});

describe("applyPageAction", () => {
  it("masque la page, répond avec la page et pose le bouton qui l'annule", async () => {
    const deps = fakeDeps("s1", []);

    await applyPageAction(REQUEST, deps);

    expect(deps.trace).toEqual([
      ["hide", "CC_A", 3],
      [
        "send",
        ROOM,
        reply(
          "Page 3 du cahier CC_A masquée. Pour l’annuler, cliquez sur « Remettre en ligne » sous ce message.",
        ),
        "button-$r",
      ],
      [
        "react",
        ROOM,
        "$sent-button-$r",
        "Remettre en ligne",
        "button-react-$r",
      ],
      audit("hidden"),
    ]);
  });

  it("remet la page en ligne et pose le bouton « Masquer la page »", async () => {
    const deps = fakeDeps("s1", []);
    deps.showPage = async () => "already-visible";

    await applyPageAction({ ...REQUEST, kind: "show" }, deps);

    expect(deps.trace).toEqual([
      [
        "send",
        ROOM,
        reply(
          "La page 3 du cahier CC_A était déjà en ligne. Pour la masquer, cliquez sur « Masquer la page » sous ce message.",
        ),
        "button-$r",
      ],
      ["react", ROOM, "$sent-button-$r", "Masquer la page", "button-react-$r"],
      [
        "audit",
        expect.objectContaining({
          tool: "show_page",
          outcome: "already-visible",
        }),
      ],
    ]);
  });

  it("laisse la page en ligne sans y toucher, puis pose « Masquer la page »", async () => {
    const deps = fakeDeps("s1", []);

    await applyPageAction({ ...REQUEST, kind: "keep" }, deps);

    expect(deps.trace).toEqual([
      [
        "send",
        ROOM,
        reply("Signalement traité : page laissée en ligne."),
        "button-$r",
      ],
      ["react", ROOM, "$sent-button-$r", "Masquer la page", "button-react-$r"],
      [
        "audit",
        expect.objectContaining({ tool: "keep_page", outcome: "kept" }),
      ],
    ]);
  });

  it("ne pose aucun bouton pour une page qui n'est plus en ligne", async () => {
    const deps = fakeDeps("s1", []);
    deps.hidePage = async () => "not-found";

    await applyPageAction(REQUEST, deps);

    expect(deps.trace).toEqual([
      ["send", ROOM, reply("Cette page n’est plus en ligne."), "button-$r"],
      audit("not-found"),
    ]);
  });

  it("le dit dans le fil, sans bouton, quand la base refuse", async () => {
    const deps = fakeDeps("s1", []);
    deps.hidePage = async () => {
      throw new Error("base indisponible");
    };

    await applyPageAction(REQUEST, deps);

    expect(deps.trace).toEqual([
      ["log", { event: "bot.action-failed", error: "base indisponible" }],
      ["send", ROOM, reply(ACTION_FAILED_REPLY), "button-$r"],
      audit("failed"),
    ]);
  });

  it("garde le résultat au journal quand la réponse ne part pas", async () => {
    const deps = fakeDeps("s1", []);
    deps.send = async () => {
      throw new Error("Tchap en 403");
    };

    await applyPageAction(REQUEST, deps);

    expect(deps.trace).toEqual([
      ["hide", "CC_A", 3],
      ["log", { event: "bot.reply-failed", error: "Tchap en 403" }],
      audit("hidden", { replyError: "Tchap en 403" }),
    ]);
  });

  it("garde le résultat au journal quand le bouton ne se pose pas", async () => {
    const deps = fakeDeps("s1", []);
    deps.react = async () => {
      throw new Error("Tchap en 429");
    };

    await applyPageAction(REQUEST, deps);

    expect(deps.trace.slice(2)).toEqual([
      ["log", { event: "bot.react-failed", error: "Tchap en 429" }],
      audit("hidden"),
    ]);
  });
});
