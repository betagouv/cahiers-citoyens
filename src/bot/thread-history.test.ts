import { describe, expect, it } from "vitest";
import type { FetchedEvent } from "../lib/tchap-account";
import {
  MAX_HISTORY_TURNS,
  outsideThreads,
  questionHistory,
} from "./thread-history";

const BOT = "@bot:matrix.test";
const MODERATOR = "@modo:matrix.test";

function event(
  eventId: string,
  sender: string,
  content: Record<string, unknown>,
): FetchedEvent {
  return { eventId, sender, content };
}

const QUESTION = event("$q", MODERATOR, {
  msgtype: "m.text",
  body: "Assistant : combien de cahiers sont en ligne ?",
  formatted_body: `<a href="https://matrix.to/#/${BOT}">Assistant</a> : combien de cahiers sont en ligne ?`,
});
const ANSWER = event("$r", BOT, {
  msgtype: "m.text",
  body: "Il y a 2 cahiers en ligne.",
});
const FOLLOW_UP = event("$f", MODERATOR, {
  msgtype: "m.text",
  body: "tu peux détailler ?",
});

describe("questionHistory", () => {
  it("rend l'échange du fil, sans la mention ni le message traité", () => {
    expect(questionHistory([QUESTION, ANSWER, FOLLOW_UP], BOT, "$f")).toEqual([
      { role: "user", text: "combien de cahiers sont en ligne ?" },
      { role: "assistant", text: "Il y a 2 cahiers en ligne." },
    ]);
  });

  it("rend l'échange de tout fil où l'assistant a écrit", () => {
    const report = event("$s", BOT, { msgtype: "m.text", body: "Signalement" });

    expect(questionHistory([report, FOLLOW_UP], BOT, "$f")).toEqual([
      { role: "assistant", text: "Signalement" },
    ]);
  });

  it("ignore un fil où l'assistant n'a jamais écrit", () => {
    const chat = event("$c", MODERATOR, {
      msgtype: "m.text",
      body: "Je regarde",
    });

    expect(questionHistory([chat, FOLLOW_UP], BOT, "$f")).toBe(undefined);
  });

  it("garde les derniers messages, coupés, et saute ceux sans texte", () => {
    const long = event("$long", MODERATOR, {
      msgtype: "m.text",
      body: "a".repeat(1001),
    });
    const redacted = event("$x", MODERATOR, {});
    const blank = event("$b", MODERATOR, { msgtype: "m.text", body: BOT });
    const replies = Array.from({ length: MAX_HISTORY_TURNS }, (_, index) =>
      event(`$${index}`, MODERATOR, { msgtype: "m.text", body: `n° ${index}` }),
    );

    const history = questionHistory(
      [QUESTION, ANSWER, redacted, blank, ...replies, long],
      BOT,
      "$f",
    );

    expect(history).toHaveLength(MAX_HISTORY_TURNS);
    expect(history?.[0]).toEqual({ role: "user", text: "n° 1" });
    expect(history?.at(-1)).toEqual({
      role: "user",
      text: `${"a".repeat(999)}…`,
    });
  });
});

describe("outsideThreads", () => {
  it("garde les messages de la conversation et leurs réponses citées, sans les fils ni les modifications", () => {
    const reply = event("$c", MODERATOR, {
      msgtype: "m.text",
      body: "et hier ?",
      "m.relates_to": { "m.in_reply_to": { event_id: "$r" } },
    });
    const odd = event("$o", MODERATOR, {
      msgtype: "m.text",
      body: "bonjour",
      "m.relates_to": null,
    });
    const inThread = event("$t", MODERATOR, {
      msgtype: "m.text",
      body: "dans le fil",
      "m.relates_to": { rel_type: "m.thread", event_id: "$racine" },
    });
    const edit = event("$e", MODERATOR, {
      msgtype: "m.text",
      body: "* corrigé",
      "m.relates_to": { rel_type: "m.replace", event_id: "$q" },
    });

    expect(
      outsideThreads([QUESTION, inThread, ANSWER, edit, reply, odd]),
    ).toEqual([QUESTION, ANSWER, reply, odd]);
  });
});
