import { describe, expect, it, vi } from "vitest";
import type { RoomRequestStatus } from "../lib/bot-api/room-request";
import type { RoomEvent, RoomReaction } from "./matrix-sync";
import { DECISION_FAILED_TEXT } from "./handle-room-decision";
import { threadReply } from "../lib/page-report/action-reply";
import { promptContent } from "./room-prompt";
import { runBot } from "./run-bot";
import { BOT, EPOCH, SETTINGS, batch, fakeDeps } from "./test-bot-deps";
import { ADMIN, ADMIN_ROOM } from "./test-bot-rooms";

const ADMINS = { ...SETTINGS, adminIds: new Set([ADMIN]) };
const NEW_ROOM = "!nord:matrix.test";
const NOW = "2026-12-10T09:31:00.000Z";

const PROMPT = {
  eventId: "$demande",
  sender: BOT,
  content: {
    ...promptContent({
      roomId: NEW_ROOM,
      inviter: "@alice:matrix.test",
      inviterName: undefined,
      name: "Équipe Nord",
      memberCount: 4,
      encrypted: true,
    }),
  },
};

function click(
  key: string,
  overrides: Partial<RoomReaction> = {},
): RoomReaction {
  return {
    kind: "reaction",
    roomId: ADMIN_ROOM,
    eventId: "$clic",
    sender: ADMIN,
    targetEventId: "$demande",
    key,
    ...overrides,
  };
}

function reply(text: string) {
  return [
    "send",
    ADMIN_ROOM,
    threadReply(text, "$demande", "$clic"),
    "room-decision-$clic",
  ];
}

// Une décision au lot s2, la demande relue en base dans l'état `status`.
function decided(
  events: RoomEvent[],
  status: RoomRequestStatus | undefined = "pending",
) {
  const deps = fakeDeps("s1", [batch("s2", { events })], {
    $demande: PROMPT,
    $autre: { ...PROMPT, eventId: "$autre", sender: "@alice:matrix.test" },
  });
  deps.readRooms = async () => ({
    allowed: [],
    requests: status === undefined ? [] : [{ roomId: NEW_ROOM, status }],
  });
  return deps;
}

describe("runBot et la décision de l'admin", () => {
  it("✅ : rejoint le salon, l'inscrit scellé, le confirme, puis y répond dès le lot suivant", async () => {
    const deps = decided([click("✅")]);
    deps.sync = vi
      .fn()
      .mockResolvedValueOnce(batch("s2", { events: [click("✅")] }))
      .mockResolvedValueOnce(
        batch("s3", {
          events: [
            {
              kind: "message",
              roomId: NEW_ROOM,
              eventId: "$q",
              sender: "@alice:matrix.test",
              body: BOT,
              formattedBody: undefined,
              mentionedUserIds: [BOT],
              threadRootId: undefined,
            },
          ],
        }),
      );
    let syncs = 2;
    deps.shouldStop = () => syncs-- === 0;

    await runBot(ADMINS, deps);

    expect(deps.trace.slice(1, 8)).toEqual([
      ["fetch", ADMIN_ROOM, "$demande"],
      ["join", NEW_ROOM],
      [
        "allow",
        EPOCH,
        ADMINS.seal.seal({
          roomId: NEW_ROOM,
          approvedBy: ADMIN,
          approvedAt: NOW,
        }),
      ],
      ["log", { event: "bot.room-allowed", room: NEW_ROOM, by: ADMIN }],
      [
        "request",
        EPOCH,
        {
          status: "accepted",
          roomId: NEW_ROOM,
          inviter: "@alice:matrix.test",
          decidedBy: ADMIN,
        },
      ],
      reply("C’est fait : j’ai rejoint le salon « Équipe Nord »."),
      ["state", "s2"],
    ]);
    expect(deps.trace).toContainEqual([
      "react",
      NEW_ROOM,
      "$q",
      "👀",
      "react-$q",
    ]);
  });

  it("❌ : refuse l'invitation et le confirme, sans rien inscrire de plus", async () => {
    const deps = decided([click("❌")]);

    await runBot(ADMINS, deps);

    expect(deps.trace.slice(2)).toEqual([
      ["fetch", ADMIN_ROOM, "$demande"],
      ["leave", NEW_ROOM],
      [
        "request",
        EPOCH,
        {
          status: "refused",
          roomId: NEW_ROOM,
          inviter: "@alice:matrix.test",
          decidedBy: ADMIN,
        },
      ],
      reply(
        "C’est noté : j’ai refusé l’invitation dans le salon « Équipe Nord ».",
      ),
      ["state", "s2"],
    ]);
    expect(deps.writeAllowedRoom).not.toHaveBeenCalled();
  });

  it("dit à l'admin quand l'invitation a disparu", async () => {
    const deps = decided([click("✅")]);
    deps.join = vi.fn(async () => "gone" as const);

    await runBot(ADMINS, deps);

    expect(deps.writeAllowedRoom).not.toHaveBeenCalled();
    expect(deps.trace.slice(3)).toEqual([
      [
        "request",
        EPOCH,
        {
          status: "expired",
          roomId: NEW_ROOM,
          inviter: "@alice:matrix.test",
          decidedBy: ADMIN,
        },
      ],
      reply(
        "L’invitation dans le salon « Équipe Nord » n’existe plus. Je n’ai rien fait.",
      ),
      ["state", "s2"],
    ]);
  });

  it("décide aussi sans trace de la demande en base", async () => {
    const deps = decided([click("✅")], undefined);

    await runBot(ADMINS, deps);

    expect(deps.join).toHaveBeenCalledWith(NEW_ROOM);
  });

  it.each([
    ["accepted", "Cette invitation a déjà été acceptée."],
    ["refused", "Cette invitation a déjà été refusée."],
    ["expired", "Cette invitation n’existe plus."],
  ] as const)(
    "ne revient pas sur une demande déjà tranchée (%s)",
    async (status, text) => {
      const deps = decided([click("❌")], status);

      await runBot(ADMINS, deps);

      expect(deps.trace.slice(2)).toEqual([
        ["fetch", ADMIN_ROOM, "$demande"],
        reply(text),
        ["state", "s2"],
      ]);
    },
  );

  it("ignore la réaction d'un compte qui n'est pas admin, même modérateur", async () => {
    const deps = decided([
      click("✅", { sender: "@modo:matrix.test" }),
      click("✅", { sender: "@alice:matrix.test" }),
    ]);

    await runBot(ADMINS, deps);

    expect(deps.trace.slice(2)).toEqual([["state", "s2"]]);
  });

  it("ignore ✅ posé par l'admin sur un message qui n'est pas une demande", async () => {
    const deps = decided([
      click("✅", { targetEventId: "$autre" }),
      click("✅", { targetEventId: "$introuvable" }),
    ]);

    await runBot(ADMINS, deps);

    expect(deps.trace.slice(2)).toEqual([
      ["fetch", ADMIN_ROOM, "$autre"],
      ["fetch", ADMIN_ROOM, "$introuvable"],
      ["log", { event: "bot.lookup-failed", error: "Tchap en 404" }],
      ["state", "s2"],
    ]);
  });

  it("dit à l'admin de réessayer quand le serveur échoue", async () => {
    const deps = decided([click("✅")]);
    deps.join = vi.fn(async () => {
      throw new Error("Tchap en 502");
    });

    await runBot(ADMINS, deps);

    expect(deps.trace.slice(3)).toEqual([
      [
        "log",
        {
          event: "bot.room-decision-failed",
          room: NEW_ROOM,
          error: "Tchap en 502",
        },
      ],
      reply(DECISION_FAILED_TEXT),
      ["state", "s2"],
    ]);
  });

  it.each(["writeAllowedRoom", "writeRoomRequest"] as const)(
    "ne confirme rien quand un worker plus récent a pris la main (%s)",
    async (write) => {
      const deps = decided([click("✅")]);
      deps[write] = vi.fn(async () => "superseded" as const);
      deps.writeCryptoState = vi.fn(async () => "superseded" as const);

      await runBot(ADMINS, deps);

      expect(deps.send).not.toHaveBeenCalled();
    },
  );
});
