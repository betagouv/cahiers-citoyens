import { describe, expect, it, vi } from "vitest";
import type { RoomMessage, SyncBatch } from "./matrix-sync";
import { type BotDeps, runBot } from "./run-bot";

const BOT = "@bot:matrix.test";
const ROOM = "!equipe:matrix.test";
const ROOMS = new Set([ROOM]);
const REPLY_TEXT =
  "Bonjour, je suis l’assistant des cahiers citoyens. Je ne sais encore rien faire : les questions et les retraits arrivent bientôt.";

function mention(eventId: string): RoomMessage {
  return {
    roomId: ROOM,
    eventId,
    sender: "@alice:matrix.test",
    body: "Bonjour",
    formattedBody: undefined,
    mentionedUserIds: [BOT],
    threadRootId: undefined,
  };
}

function batch(nextBatch: string, overrides: Partial<SyncBatch> = {}) {
  return { nextBatch, messages: [], invitedRoomIds: [], ...overrides };
}

// Un faux environnement qui rejoue les lots de `/sync` dans l'ordre, puis
// s'arrête quand il n'en reste plus.
function fakeDeps(
  token: string | undefined,
  syncs: (SyncBatch | Error)[],
): BotDeps & { trace: unknown[] } {
  const trace: unknown[] = [];
  return {
    trace,
    whoAmI: async () => BOT,
    sync: vi.fn(async (since: string | undefined) => {
      trace.push(["sync", since]);
      const next = syncs.shift();
      if (next instanceof Error) throw next;
      return next ?? batch("fin");
    }),
    join: vi.fn(async (roomId: string) => {
      trace.push(["join", roomId]);
    }),
    react: vi.fn(async (roomId, eventId, key, txnId) => {
      trace.push(["react", roomId, eventId, key, txnId]);
    }),
    typing: vi.fn(async (roomId: string, userId: string, on: boolean) => {
      trace.push(["typing", roomId, userId, on]);
    }),
    send: vi.fn(async (roomId, content, txnId) => {
      trace.push(["send", roomId, content, txnId]);
    }),
    readSyncToken: async () => token,
    writeSyncToken: vi.fn(async (value: string) => {
      trace.push(["token", value]);
    }),
    recordAudit: vi.fn(async (row) => {
      trace.push(["audit", row]);
    }),
    sleep: vi.fn(async (ms: number) => {
      trace.push(["sleep", ms]);
    }),
    log: vi.fn((line) => {
      trace.push(["log", line]);
    }),
    shouldStop: () => syncs.length === 0,
  };
}

describe("runBot", () => {
  it("au premier démarrage, prend le jeton courant sans répondre à l'historique", async () => {
    const deps = fakeDeps(undefined, [
      batch("s1", {
        messages: [mention("$ancien")],
        invitedRoomIds: [ROOM, "!autre:matrix.test"],
      }),
    ]);

    await runBot(ROOMS, deps);

    expect(deps.trace).toEqual([
      ["log", { event: "bot.started", user: BOT }],
      ["sync", undefined],
      ["join", ROOM],
      ["token", "s1"],
    ]);
  });

  it("répond à une mention dans un fil, l'inscrit au journal, puis avance le jeton", async () => {
    const deps = fakeDeps("s1", [
      batch("s2", {
        messages: [
          { ...mention("$q"), mentionedUserIds: [] },
          { ...mention("$q2"), threadRootId: "$racine" },
        ],
      }),
    ]);

    await runBot(ROOMS, deps);

    expect(deps.trace.slice(1)).toEqual([
      ["sync", "s1"],
      ["react", ROOM, "$q2", "👀", "react-$q2"],
      ["typing", ROOM, BOT, true],
      [
        "send",
        ROOM,
        {
          msgtype: "m.text",
          body: REPLY_TEXT,
          "m.relates_to": {
            rel_type: "m.thread",
            event_id: "$racine",
            is_falling_back: true,
            "m.in_reply_to": { event_id: "$q2" },
          },
        },
        "reply-$q2",
      ],
      ["typing", ROOM, BOT, false],
      [
        "audit",
        {
          matrixUser: "@alice:matrix.test",
          room: ROOM,
          tool: "mention",
          params: { eventId: "$q2" },
          outcome: "replied",
        },
      ],
      ["token", "s2"],
    ]);
  });

  it("inscrit un envoi échoué au journal et poursuit le lot", async () => {
    const deps = fakeDeps("s1", [batch("s2", { messages: [mention("$q")] })]);
    deps.send = async () => {
      throw new Error("Tchap en 403");
    };

    await runBot(ROOMS, deps);

    expect(deps.trace.slice(2)).toEqual([
      ["react", ROOM, "$q", "👀", "react-$q"],
      ["typing", ROOM, BOT, true],
      ["log", { event: "bot.reply-failed", error: "Tchap en 403" }],
      ["typing", ROOM, BOT, false],
      [
        "audit",
        {
          matrixUser: "@alice:matrix.test",
          room: ROOM,
          tool: "mention",
          params: { eventId: "$q", error: "Tchap en 403" },
          outcome: "failed",
        },
      ],
      ["token", "s2"],
    ]);
  });

  it("envoie et inscrit la réponse même si l'indicateur d'écriture échoue", async () => {
    const deps = fakeDeps("s1", [batch("s2", { messages: [mention("$q")] })]);
    deps.typing = async () => {
      throw new Error("Tchap en 429");
    };

    await runBot(ROOMS, deps);

    expect(deps.trace.slice(2)).toEqual([
      ["react", ROOM, "$q", "👀", "react-$q"],
      ["log", { event: "bot.typing-failed", error: "Tchap en 429" }],
      ["send", ROOM, expect.anything(), "reply-$q"],
      ["log", { event: "bot.typing-failed", error: "Tchap en 429" }],
      [
        "audit",
        {
          matrixUser: "@alice:matrix.test",
          room: ROOM,
          tool: "mention",
          params: { eventId: "$q" },
          outcome: "replied",
        },
      ],
      ["token", "s2"],
    ]);
  });

  it("inscrit la réponse même si l'arrêt de l'indicateur d'écriture échoue", async () => {
    const deps = fakeDeps("s1", [batch("s2", { messages: [mention("$q")] })]);
    const trace = deps.trace;
    deps.typing = async (roomId, userId, on) => {
      if (!on) throw new Error("Tchap en 429");
      trace.push(["typing", roomId, userId, on]);
    };

    await runBot(ROOMS, deps);

    expect(trace.slice(2)).toEqual([
      ["react", ROOM, "$q", "👀", "react-$q"],
      ["typing", ROOM, BOT, true],
      ["send", ROOM, expect.anything(), "reply-$q"],
      ["log", { event: "bot.typing-failed", error: "Tchap en 429" }],
      ["audit", expect.objectContaining({ outcome: "replied" })],
      ["token", "s2"],
    ]);
  });

  it("répond et inscrit la réponse même si la réaction échoue", async () => {
    const deps = fakeDeps("s1", [batch("s2", { messages: [mention("$q")] })]);
    deps.react = async () => {
      throw new Error("Tchap en 403");
    };

    await runBot(ROOMS, deps);

    expect(deps.trace.slice(2)).toEqual([
      ["log", { event: "bot.react-failed", error: "Tchap en 403" }],
      ["typing", ROOM, BOT, true],
      ["send", ROOM, expect.anything(), "reply-$q"],
      ["typing", ROOM, BOT, false],
      ["audit", expect.objectContaining({ outcome: "replied" })],
      ["token", "s2"],
    ]);
  });

  it("journalise une invitation qui échoue sans arrêter le cycle", async () => {
    const deps = fakeDeps("s1", [batch("s2", { invitedRoomIds: [ROOM] })]);
    deps.join = async () => {
      throw "refus";
    };

    await runBot(ROOMS, deps);

    expect(deps.trace.slice(2)).toEqual([
      ["log", { event: "bot.join-failed", error: "refus" }],
      ["token", "s2"],
    ]);
  });

  it("après un échec, attend de plus en plus longtemps, jusqu'à 60 s, et reprend au même jeton", async () => {
    const failures = Array.from({ length: 6 }, () => new Error("réseau"));
    const deps = fakeDeps("s1", [
      ...failures,
      batch("s2"),
      new Error("réseau"),
    ]);

    await runBot(ROOMS, deps);

    expect(vi.mocked(deps.sleep).mock.calls.map(([ms]) => ms)).toEqual([
      5_000, 10_000, 20_000, 40_000, 60_000, 60_000, 5_000,
    ]);
    expect(vi.mocked(deps.sync).mock.calls.map(([since]) => since)).toEqual([
      ...failures.map(() => "s1"),
      "s1",
      "s2",
    ]);
    expect(deps.log).toHaveBeenCalledWith({
      event: "bot.cycle-failed",
      error: "réseau",
    });
  });

  it("ne relance pas de cycle une fois l'arrêt demandé", async () => {
    const deps = fakeDeps("s1", []);

    await runBot(ROOMS, deps);

    expect(deps.sync).not.toHaveBeenCalled();
  });
});
