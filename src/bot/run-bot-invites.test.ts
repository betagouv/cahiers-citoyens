import { describe, expect, it, vi } from "vitest";
import type { BotDeps } from "./bot-deps";
import { promptContent } from "./room-prompt";
import { runBot } from "./run-bot";
import {
  BOT,
  EPOCH,
  ROOM,
  SETTINGS,
  batch,
  fakeDeps,
  invite,
} from "./test-bot-deps";
import { ADMIN, ADMIN_ROOM } from "./test-bot-rooms";

const ADMINS = { ...SETTINGS, adminIds: new Set([ADMIN]) };
const NEW_ROOM = "!nord:matrix.test";

const PROMPT = promptContent({
  roomId: NEW_ROOM,
  inviter: "@alice:matrix.test",
  inviterName: "Camille Martin",
  name: "Équipe Nord",
  memberCount: 4,
  encrypted: true,
});

const TXN = `room-request-s2-${NEW_ROOM}-${ADMIN}`;

describe("runBot et les invitations", () => {
  it("sans admin, ignore une invitation hors liste, comme avant", async () => {
    const deps = fakeDeps("s1", [batch("s2", { invites: [invite(NEW_ROOM)] })]);

    await runBot(SETTINGS, deps);

    expect(deps.trace.slice(2)).toEqual([["state", "s2"]]);
  });

  it("rejoint aussitôt un salon de la liste, sans rien demander", async () => {
    const deps = fakeDeps("s1", [batch("s2", { invites: [invite(ROOM)] })]);

    await runBot(ADMINS, deps);

    expect(deps.trace.slice(2)).toEqual([
      ["join", ROOM],
      ["state", "s2"],
    ]);
  });

  it("demande à l'admin, en privé, avec ses deux boutons, puis garde la demande en attente", async () => {
    const deps = fakeDeps("s1", [
      batch("s2", {
        invites: [invite(NEW_ROOM, { name: "Équipe Nord", encrypted: true })],
      }),
    ]);

    await runBot(ADMINS, deps);

    expect(deps.trace.slice(2)).toEqual([
      ["name", "@alice:matrix.test"],
      ["send", ADMIN_ROOM, PROMPT, TXN],
      ["react", ADMIN_ROOM, `$sent-${TXN}`, "✅", `${TXN}-accept`],
      ["react", ADMIN_ROOM, `$sent-${TXN}`, "❌", `${TXN}-refuse`],
      [
        "request",
        EPOCH,
        { status: "pending", roomId: NEW_ROOM, inviter: "@alice:matrix.test" },
      ],
      ["state", "s2"],
    ]);
    expect(deps.join).not.toHaveBeenCalled();
  });

  it("ne redemande pas un salon déjà en attente", async () => {
    const deps = fakeDeps("s1", [batch("s2", { invites: [invite(NEW_ROOM)] })]);
    deps.readRooms = async () => ({
      allowed: [],
      requests: [{ roomId: NEW_ROOM, status: "pending" }],
    });

    await runBot(ADMINS, deps);

    expect(deps.trace.slice(2)).toEqual([["state", "s2"]]);
  });

  it("présente le salon sans nom affiché ni nombre de membres quand le serveur ne les donne pas", async () => {
    const deps = fakeDeps("s1", [batch("s2", { invites: [invite(NEW_ROOM)] })]);
    deps.displayName = vi.fn(async () => {
      throw new Error("Tchap en 404");
    });
    deps.memberCount = vi.fn(async () => {
      throw new Error("réseau");
    });

    await runBot(ADMINS, deps);

    expect(deps.send).toHaveBeenCalledWith(
      ADMIN_ROOM,
      promptContent({
        roomId: NEW_ROOM,
        inviter: "@alice:matrix.test",
        inviterName: undefined,
        name: undefined,
        memberCount: undefined,
        encrypted: false,
      }),
      TXN,
    );
  });

  it("journalise un admin injoignable, demande aux autres, et garde la demande", async () => {
    const deps = fakeDeps("s1", [batch("s2", { invites: [invite(NEW_ROOM)] })]);
    deps.send = vi
      .fn<BotDeps["send"]>()
      .mockRejectedValueOnce(new Error("Tchap en 403"))
      .mockResolvedValue("$demande");

    await runBot(
      { ...ADMINS, adminIds: new Set(["@injoignable:matrix.test", ADMIN]) },
      deps,
    );

    expect(deps.trace).toContainEqual([
      "log",
      {
        event: "bot.room-request-failed",
        room: NEW_ROOM,
        error: "Tchap en 403",
      },
    ]);
    expect(deps.writeRoomRequest).toHaveBeenCalledTimes(1);
  });

  it("ne garde aucune demande quand aucun admin ne l'a reçue, et le cycle continue", async () => {
    const deps = fakeDeps("s1", [batch("s2", { invites: [invite(NEW_ROOM)] })]);
    deps.directRooms = vi.fn(async () => {
      throw new Error("Tchap en 500");
    });

    await runBot(ADMINS, deps);

    expect(deps.trace[1]).toEqual([
      "log",
      { event: "bot.lookup-failed", error: "Tchap en 500" },
    ]);
    expect(deps.trace.slice(4)).toEqual([
      [
        "log",
        {
          event: "bot.room-request-failed",
          room: NEW_ROOM,
          error: "Tchap en 500",
        },
      ],
      ["state", "s2"],
    ]);
  });

  it("ne demande rien pour une invitation sans expéditeur", async () => {
    const deps = fakeDeps("s1", [
      batch("s2", { invites: [invite(NEW_ROOM, { inviter: undefined })] }),
    ]);

    await runBot(ADMINS, deps);

    expect(deps.trace.slice(2)).toEqual([
      [
        "log",
        {
          event: "bot.room-request-failed",
          room: NEW_ROOM,
          error: "invitation sans expéditeur",
        },
      ],
      ["state", "s2"],
    ]);
  });

  it("retire de la liste un salon quitté, d'où il n'écoute plus rien", async () => {
    const mention = {
      kind: "message" as const,
      roomId: ROOM,
      eventId: "$q",
      sender: "@alice:matrix.test",
      body: BOT,
      formattedBody: undefined,
      mentionedUserIds: [BOT],
      threadRootId: undefined,
    };
    const deps = fakeDeps("s1", [
      batch("s2", { leftRoomIds: [ROOM, "!autre:matrix.test"] }),
      batch("s3", { events: [mention] }),
    ]);

    await runBot(SETTINGS, deps);

    expect(deps.trace.slice(2)).toEqual([
      ["remove", EPOCH, ROOM],
      ["log", { event: "bot.room-removed", room: ROOM }],
      ["state", "s2"],
      ["sync", "s2"],
      ["state", "s3"],
    ]);
  });
});
