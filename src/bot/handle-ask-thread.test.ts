import { describe, expect, it } from "vitest";
import type { FetchedEvent } from "../lib/tchap-account";
import { handleAsk, handleFollowUp } from "./handle-ask";
import { threadReply } from "../lib/page-report/action-reply";
import { BOT, ROOM, fakeDeps } from "./test-bot-deps";

const MODERATOR = "@modo:matrix.test";

const QUESTION: FetchedEvent = {
  eventId: "$q",
  sender: MODERATOR,
  content: { msgtype: "m.text", body: `${BOT} combien de cahiers en ligne ?` },
};
const ANSWER: FetchedEvent = {
  eventId: "$r",
  sender: BOT,
  content: {
    msgtype: "m.text",
    body: "Il y a 2 cahiers en ligne.",
  },
};
const REPORT: FetchedEvent = {
  eventId: "$s",
  sender: BOT,
  content: { msgtype: "m.text", body: "Page signalée" },
};

const HISTORY = [
  { role: "user", text: "combien de cahiers en ligne ?" },
  { role: "assistant", text: "Il y a 2 cahiers en ligne." },
];

function action<K extends "ask" | "follow-up">(kind: K, root: string) {
  return {
    kind,
    question: "tu peux détailler ?",
    roomId: ROOM,
    inReplyTo: "$f",
    threadRootId: root,
    sender: MODERATOR,
  };
}

function answered(root: string, followUp: boolean) {
  return [
    [
      "send",
      ROOM,
      {
        ...threadReply("12 cahiers.", root, "$f"),
        format: "org.matrix.custom.html",
        formatted_body: "<p>12 cahiers.</p>",
        "m.mentions": {},
      },
      "reply-$f",
    ],
    [
      "audit",
      {
        matrixUser: MODERATOR,
        room: ROOM,
        tool: "ask",
        params: {
          eventId: "$f",
          question: "tu peux détailler ?",
          ...(followUp ? { followUp: "true" } : {}),
          queries: "select 12",
        },
        outcome: "answered",
      },
    ],
  ];
}

describe("handleFollowUp", () => {
  it("répond à une relance dans le fil d'une question, avec l'échange", async () => {
    const deps = fakeDeps("s1", [], { $q: QUESTION }, { $q: [ANSWER] });

    await handleFollowUp(action("follow-up", "$q"), BOT, deps);

    expect(deps.trace).toEqual([
      ["fetch", ROOM, "$q"],
      ["thread", ROOM, "$q"],
      ["react", ROOM, "$f", "👀", "react-$f"],
      ["typing", ROOM, BOT, true],
      ["name", MODERATOR],
      ["ask", "tu peux détailler ?", HISTORY, { firstName: "Camille" }],
      ...answered("$q", true),
      ["typing", ROOM, BOT, false],
    ]);
  });

  it("répond dans tout fil où l'assistant a écrit, signalement compris", async () => {
    const deps = fakeDeps("s1", [], { $s: REPORT }, { $s: [] });

    await handleFollowUp(action("follow-up", "$s"), BOT, deps);

    expect(deps.trace).toContainEqual([
      "ask",
      "tu peux détailler ?",
      [{ role: "assistant", text: "Page signalée" }],
      { firstName: "Camille" },
    ]);
  });

  it("se tait dans un fil où l'assistant n'a jamais écrit", async () => {
    const deps = fakeDeps("s1", [], { $q: QUESTION }, { $q: [] });

    await handleFollowUp(action("follow-up", "$q"), BOT, deps);

    expect(deps.trace).toEqual([
      ["fetch", ROOM, "$q"],
      ["thread", ROOM, "$q"],
    ]);
  });

  it("se tait quand le fil ne se relit pas", async () => {
    const deps = fakeDeps("s1", [], { $q: QUESTION });

    await handleFollowUp(action("follow-up", "$q"), BOT, deps);

    expect(deps.trace).toEqual([
      ["fetch", ROOM, "$q"],
      ["thread", ROOM, "$q"],
      ["log", { event: "bot.lookup-failed", error: "Tchap en 404" }],
    ]);
  });
});

describe("handleAsk, dans un fil", () => {
  it("passe l'échange d'un fil de question", async () => {
    const deps = fakeDeps("s1", [], { $q: QUESTION }, { $q: [ANSWER] });

    await handleAsk(action("ask", "$q"), BOT, deps);

    expect(deps.trace).toEqual([
      ["fetch", ROOM, "$q"],
      ["thread", ROOM, "$q"],
      ["name", MODERATOR],
      ["ask", "tu peux détailler ?", HISTORY, { firstName: "Camille" }],
      ...answered("$q", false),
    ]);
  });

  it("répond sans historique dans un fil où l'assistant n'a pas écrit", async () => {
    const deps = fakeDeps("s1", [], { $q: QUESTION }, { $q: [] });

    await handleAsk(action("ask", "$q"), BOT, deps);

    expect(deps.trace.slice(2)).toEqual([
      ["name", MODERATOR],
      ["ask", "tu peux détailler ?", { firstName: "Camille" }],
      ...answered("$q", false),
    ]);
  });

  it("répond sans historique quand le fil ne se relit pas", async () => {
    const deps = fakeDeps("s1", []);

    await handleAsk(action("ask", "$q"), BOT, deps);

    expect(deps.trace.slice(2)).toEqual([
      ["log", { event: "bot.lookup-failed", error: "Tchap en 404" }],
      ["name", MODERATOR],
      ["ask", "tu peux détailler ?", { firstName: "Camille" }],
      ...answered("$q", false),
    ]);
  });
});
