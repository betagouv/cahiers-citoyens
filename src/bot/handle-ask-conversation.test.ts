import { describe, expect, it } from "vitest";
import type { FetchedEvent } from "../lib/tchap-account";
import { handleAsk } from "./handle-ask";
import { BOT, fakeDeps } from "./test-bot-deps";

const ADMIN = "@admin:matrix.test";
const PRIVATE = "!prive:matrix.test";

function said(
  eventId: string,
  sender: string,
  body: string,
  relation?: Record<string, unknown>,
): FetchedEvent {
  return {
    eventId,
    sender,
    content: {
      msgtype: "m.text",
      body,
      ...(relation === undefined ? {} : { "m.relates_to": relation }),
    },
  };
}

// L'admin pose une question dans le fil principal de sa conversation privée.
const ASK = {
  kind: "ask" as const,
  question: "Et en Bretagne ?",
  roomId: PRIVATE,
  inReplyTo: "$f",
  threadRootId: undefined,
  sender: ADMIN,
};

const ANSWERED = [
  [
    "send",
    PRIVATE,
    {
      msgtype: "m.text",
      body: "12 cahiers.",
      format: "org.matrix.custom.html",
      formatted_body: "<p>12 cahiers.</p>",
      "m.mentions": {},
    },
    "reply-$f",
  ],
  [
    "audit",
    {
      matrixUser: ADMIN,
      room: PRIVATE,
      tool: "ask",
      params: {
        eventId: "$f",
        question: "Et en Bretagne ?",
        queries: "select 12",
      },
      outcome: "answered",
    },
  ],
];

describe("handleAsk, hors fil", () => {
  it("passe au modèle la conversation récente, sans les fils, les modifications ni la question", async () => {
    const deps = fakeDeps(
      "s1",
      [],
      {},
      {},
      {
        [PRIVATE]: [
          said("$q", ADMIN, "Combien de cahiers ?"),
          said("$r", BOT, "Il y a 2 cahiers."),
          said("$p", BOT, "Puis-je rejoindre le salon Nord ?"),
          said("$t", ADMIN, "oui", { rel_type: "m.thread", event_id: "$p" }),
          said("$e", ADMIN, "* Combien ?", {
            rel_type: "m.replace",
            event_id: "$q",
          }),
          said("$f", ADMIN, "Et en Bretagne ?"),
        ],
      },
    );

    await handleAsk(ASK, BOT, deps);

    expect(deps.trace).toEqual([
      ["recent", PRIVATE],
      ["name", ADMIN],
      [
        "ask",
        "Et en Bretagne ?",
        [
          { role: "user", text: "Combien de cahiers ?" },
          { role: "assistant", text: "Il y a 2 cahiers." },
          { role: "assistant", text: "Puis-je rejoindre le salon Nord ?" },
        ],
        { firstName: "Camille" },
      ],
      ...ANSWERED,
    ]);
  });

  it("répond sans historique quand la conversation ne se relit pas", async () => {
    const deps = fakeDeps("s1", []);

    await handleAsk(ASK, BOT, deps);

    expect(deps.trace).toEqual([
      ["recent", PRIVATE],
      ["log", { event: "bot.lookup-failed", error: "Tchap en 404" }],
      ["name", ADMIN],
      ["ask", "Et en Bretagne ?", { firstName: "Camille" }],
      ...ANSWERED,
    ]);
  });
});
