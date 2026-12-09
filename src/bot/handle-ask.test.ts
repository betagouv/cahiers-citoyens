import { describe, expect, it, vi } from "vitest";
import type { BotDeps } from "./bot-deps";
import {
  ASK_FAILED_REPLY,
  ASK_UNCONFIGURED_REPLY,
  MAX_ANSWER_LENGTH,
  handleAsk,
} from "./handle-ask";
import { handleMention } from "./handle-mention";
import { ANSWER_KEY } from "../lib/tchap";
import { threadReply } from "./page-action";
import { BOT, ROOM, fakeDeps } from "./test-bot-deps";

function answerReply(text: string, root = "$q", inReplyTo = "$q") {
  return { ...threadReply(text, root, inReplyTo), [ANSWER_KEY]: true };
}

const MODERATOR = "@modo:matrix.test";

const ASK = {
  kind: "ask",
  question: "Combien de cahiers sont publiés ?",
  roomId: ROOM,
  inReplyTo: "$q",
  threadRootId: "$q",
  sender: MODERATOR,
} as const;

function audit(params: Record<string, string>, outcome: string) {
  return [
    "audit",
    {
      matrixUser: MODERATOR,
      room: ROOM,
      tool: "ask",
      params: {
        eventId: "$q",
        question: "Combien de cahiers sont publiés ?",
        ...params,
      },
      outcome,
    },
  ];
}

describe("handleAsk", () => {
  it("répond dans le fil, entre 👀 et la fin de l'indicateur d'écriture", async () => {
    const deps = fakeDeps("s1", []);

    await handleMention(ASK, BOT, deps);

    expect(deps.trace).toEqual([
      ["react", ROOM, "$q", "👀", "react-$q"],
      ["typing", ROOM, BOT, true],
      ["ask", "Combien de cahiers sont publiés ?"],
      ["send", ROOM, answerReply("12 cahiers."), "reply-$q"],
      audit({ queries: "select 12" }, "answered"),
      ["typing", ROOM, BOT, false],
    ]);
  });

  it("coupe une réponse trop longue", async () => {
    const deps = fakeDeps("s1", []);
    deps.ask = async () => ({
      status: "answered",
      answer: "a".repeat(MAX_ANSWER_LENGTH + 1),
      queries: [],
    });

    await handleAsk(ASK, BOT, deps);

    expect(deps.trace[0]).toEqual([
      "send",
      ROOM,
      answerReply(`${"a".repeat(MAX_ANSWER_LENGTH - 1)}…`),
      "reply-$q",
    ]);
  });

  it("s'excuse et journalise l'échec du modèle", async () => {
    const deps = fakeDeps("s1", []);
    deps.ask = vi.fn<BotDeps["ask"]>(async () => ({
      status: "failed",
      error: "Albert en 503",
      queries: ["select 1", "select 2"],
    }));

    await handleAsk(ASK, BOT, deps);

    expect(deps.trace).toEqual([
      ["log", { event: "bot.ask-failed", error: "Albert en 503" }],
      ["send", ROOM, answerReply(ASK_FAILED_REPLY), "reply-$q"],
      audit(
        { queries: "select 1\n\nselect 2", error: "Albert en 503" },
        "failed",
      ),
    ]);
  });

  it("dit qu'il n'est pas configuré sans accès au modèle", async () => {
    const deps = fakeDeps("s1", []);
    deps.ask = async () => ({ status: "unconfigured" });

    await handleAsk(ASK, BOT, deps);

    expect(deps.trace).toEqual([
      ["send", ROOM, answerReply(ASK_UNCONFIGURED_REPLY), "reply-$q"],
      audit({ queries: "" }, "unconfigured"),
    ]);
  });

  it("journalise l'échec de l'envoi", async () => {
    const deps = fakeDeps("s1", []);
    deps.send = async () => {
      throw new Error("Tchap en 500");
    };

    await handleAsk(ASK, BOT, deps);

    expect(deps.trace.slice(1)).toEqual([
      ["log", { event: "bot.reply-failed", error: "Tchap en 500" }],
      audit({ queries: "select 12", error: "Tchap en 500" }, "failed"),
    ]);
  });
});
