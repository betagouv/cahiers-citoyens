import { describe, expect, it, vi } from "vitest";
import { mentionReply } from "./mention-replies";
import type { RoomMessage } from "./matrix-sync";
import { runBot } from "./run-bot";
import { BOT, EPOCH, ROOM, batch, fakeDeps } from "./test-bot-deps";

const SETTINGS = {
  roomIds: new Set([ROOM]),
  moderatorIds: new Set(["@modo:matrix.test"]),
};

function mention(eventId: string): RoomMessage {
  return {
    kind: "message",
    roomId: ROOM,
    eventId,
    sender: "@alice:matrix.test",
    body: BOT,
    formattedBody: undefined,
    mentionedUserIds: [BOT],
    threadRootId: undefined,
  };
}

describe("runBot", () => {
  it("au premier démarrage, prend le jeton courant sans répondre à l'historique", async () => {
    const deps = fakeDeps(undefined, [
      batch("s1", {
        events: [mention("$ancien")],
        invitedRoomIds: [ROOM, "!autre:matrix.test"],
      }),
    ]);

    await runBot(SETTINGS, deps);

    expect(deps.trace).toEqual([
      [
        "log",
        {
          event: "bot.started",
          user: BOT,
          device: "BOTDEVICE",
          identityKey: "cle-identite",
          restored: false,
          epoch: EPOCH,
        },
      ],
      ["sync", undefined],
      ["join", ROOM],
      ["state", "s1"],
    ]);
  });

  it("répond à une mention dans un fil, l'inscrit au journal, puis avance le jeton", async () => {
    const deps = fakeDeps("s1", [
      batch("s2", {
        events: [
          { ...mention("$q"), body: "Bonjour", mentionedUserIds: [] },
          { ...mention("$q2"), threadRootId: "$racine" },
        ],
      }),
    ]);

    await runBot(SETTINGS, deps);

    expect(deps.trace.slice(1)).toEqual([
      ["sync", "s1"],
      ["react", ROOM, "$q2", "👀", "react-$q2"],
      ["typing", ROOM, BOT, true],
      ["name", "@alice:matrix.test"],
      [
        "send",
        ROOM,
        {
          msgtype: "m.text",
          ...mentionReply("help", "Camille"),
          "m.relates_to": {
            rel_type: "m.thread",
            event_id: "$racine",
            is_falling_back: true,
            "m.in_reply_to": { event_id: "$q2" },
          },
        },
        "reply-$q2",
      ],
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
      ["typing", ROOM, BOT, false],
      ["state", "s2"],
    ]);
  });

  it("fait répondre à la question d'un modérateur", async () => {
    const deps = fakeDeps("s1", [
      batch("s2", {
        events: [
          {
            ...mention("$q"),
            sender: "@modo:matrix.test",
            body: `${BOT} combien de cahiers ?`,
          },
        ],
      }),
    ]);

    await runBot(SETTINGS, deps);

    expect(deps.trace).toContainEqual([
      "ask",
      "combien de cahiers ?",
      { firstName: "Camille" },
    ]);
  });

  it("relit le fil d'une relance de modérateur, et s'y tait si l'assistant n'y a pas écrit", async () => {
    const deps = fakeDeps(
      "s1",
      [
        batch("s2", {
          events: [
            {
              ...mention("$relance"),
              sender: "@modo:matrix.test",
              body: "tu peux détailler ?",
              mentionedUserIds: [],
              threadRootId: "$signalement",
            },
          ],
        }),
      ],
      {
        $signalement: {
          eventId: "$signalement",
          sender: "@modo:matrix.test",
          content: { msgtype: "m.text", body: "On en parle ?" },
        },
      },
      { $signalement: [] },
    );

    await runBot(SETTINGS, deps);

    expect(deps.trace.slice(2)).toEqual([
      ["fetch", ROOM, "$signalement"],
      ["thread", ROOM, "$signalement"],
      ["state", "s2"],
    ]);
  });

  it("inscrit un envoi échoué au journal et poursuit le lot", async () => {
    const deps = fakeDeps("s1", [batch("s2", { events: [mention("$q")] })]);
    deps.send = async () => {
      throw new Error("Tchap en 403");
    };

    await runBot(SETTINGS, deps);

    expect(deps.trace.slice(2)).toEqual([
      ["react", ROOM, "$q", "👀", "react-$q"],
      ["typing", ROOM, BOT, true],
      ["name", "@alice:matrix.test"],
      ["log", { event: "bot.reply-failed", error: "Tchap en 403" }],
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
      ["typing", ROOM, BOT, false],
      ["state", "s2"],
    ]);
  });

  it("envoie et inscrit la réponse même si l'indicateur d'écriture échoue", async () => {
    const deps = fakeDeps("s1", [batch("s2", { events: [mention("$q")] })]);
    deps.typing = async () => {
      throw new Error("Tchap en 429");
    };

    await runBot(SETTINGS, deps);

    expect(deps.trace.slice(2)).toEqual([
      ["react", ROOM, "$q", "👀", "react-$q"],
      ["log", { event: "bot.typing-failed", error: "Tchap en 429" }],
      ["name", "@alice:matrix.test"],
      ["send", ROOM, expect.anything(), "reply-$q"],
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
      ["log", { event: "bot.typing-failed", error: "Tchap en 429" }],
      ["state", "s2"],
    ]);
  });

  it("inscrit la réponse même si l'arrêt de l'indicateur d'écriture échoue", async () => {
    const deps = fakeDeps("s1", [batch("s2", { events: [mention("$q")] })]);
    const trace = deps.trace;
    deps.typing = async (roomId, userId, on) => {
      if (!on) throw new Error("Tchap en 429");
      trace.push(["typing", roomId, userId, on]);
    };

    await runBot(SETTINGS, deps);

    expect(trace.slice(2)).toEqual([
      ["react", ROOM, "$q", "👀", "react-$q"],
      ["typing", ROOM, BOT, true],
      ["name", "@alice:matrix.test"],
      ["send", ROOM, expect.anything(), "reply-$q"],
      ["audit", expect.objectContaining({ outcome: "replied" })],
      ["log", { event: "bot.typing-failed", error: "Tchap en 429" }],
      ["state", "s2"],
    ]);
  });

  it("répond et inscrit la réponse même si la réaction échoue", async () => {
    const deps = fakeDeps("s1", [batch("s2", { events: [mention("$q")] })]);
    deps.react = async () => {
      throw new Error("Tchap en 403");
    };

    await runBot(SETTINGS, deps);

    expect(deps.trace.slice(2)).toEqual([
      ["log", { event: "bot.react-failed", error: "Tchap en 403" }],
      ["typing", ROOM, BOT, true],
      ["name", "@alice:matrix.test"],
      ["send", ROOM, expect.anything(), "reply-$q"],
      ["audit", expect.objectContaining({ outcome: "replied" })],
      ["typing", ROOM, BOT, false],
      ["state", "s2"],
    ]);
  });

  it("traite le clic d'un modérateur sur un bouton, et lui seul", async () => {
    function reaction(eventId: string, sender: string, key: string) {
      return {
        kind: "reaction" as const,
        roomId: ROOM,
        eventId,
        sender,
        targetEventId: "$signalement",
        key,
      };
    }
    const deps = fakeDeps("s1", [
      batch("s2", {
        events: [
          reaction("$r1", BOT, "Masquer la page"),
          reaction("$r2", "@alice:matrix.test", "Masquer la page"),
          reaction("$r3", "@modo:matrix.test", "✅"),
          reaction("$r4", "@modo:matrix.test", "Masquer la page"),
        ],
      }),
    ]);

    await runBot(SETTINGS, deps);

    expect(deps.trace.slice(2)).toEqual([
      ["fetch", ROOM, "$signalement"],
      ["log", { event: "bot.lookup-failed", error: "Tchap en 404" }],
      ["state", "s2"],
    ]);
  });

  it("journalise une invitation qui échoue sans arrêter le cycle", async () => {
    const deps = fakeDeps("s1", [batch("s2", { invitedRoomIds: [ROOM] })]);
    deps.join = async () => {
      throw "refus";
    };

    await runBot(SETTINGS, deps);

    expect(deps.trace.slice(2)).toEqual([
      ["log", { event: "bot.join-failed", error: "refus" }],
      ["state", "s2"],
    ]);
  });

  it("après un échec, attend de plus en plus longtemps, jusqu'à 60 s, et reprend au même jeton", async () => {
    const failures = Array.from({ length: 6 }, () => new Error("réseau"));
    const deps = fakeDeps("s1", [
      ...failures,
      batch("s2"),
      new Error("réseau"),
    ]);

    await runBot(SETTINGS, deps);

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

    await runBot(SETTINGS, deps);

    expect(deps.sync).not.toHaveBeenCalled();
  });
});
