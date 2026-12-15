import { describe, expect, it, vi } from "vitest";
import type { RoomMessage } from "./matrix-sync";
import { runBot } from "./run-bot";
import { BOT, SETTINGS, batch, fakeDeps, invite } from "./test-bot-deps";
import { ADMIN, ADMIN_ROOM } from "./test-bot-rooms";

// L'admin est aussi modérateur : il peut poser des questions sur la base.
const ADMINS = {
  ...SETTINGS,
  adminIds: new Set([ADMIN]),
  moderatorIds: new Set(["@modo:matrix.test", ADMIN]),
};

function said(
  roomId: string,
  sender: string,
  eventId: string,
  overrides: Partial<RoomMessage> = {},
): RoomMessage {
  return {
    kind: "message",
    roomId,
    eventId,
    sender,
    body: "Combien de cahiers ?",
    formattedBody: undefined,
    mentionedUserIds: [],
    threadRootId: undefined,
    ...overrides,
  };
}

function repliedTo(deps: ReturnType<typeof fakeDeps>): string[] {
  return vi
    .mocked(deps.send)
    .mock.calls.map(([roomId, , txnId]) => `${roomId} ${txnId}`);
}

describe("runBot et la conversation privée avec l'admin", () => {
  it("répond hors fil à l'admin sans mention, et ignore tout autre compte, même avec une mention", async () => {
    const deps = fakeDeps(
      "s1",
      [
        batch("s2", {
          events: [
            said(ADMIN_ROOM, ADMIN, "$admin"),
            said(ADMIN_ROOM, "@alice:matrix.test", "$alice", {
              mentionedUserIds: [BOT],
            }),
            said("!ailleurs:matrix.test", ADMIN, "$ailleurs", {
              mentionedUserIds: [BOT],
            }),
          ],
        }),
      ],
      {},
      {},
      { [ADMIN_ROOM]: [] },
    );

    await runBot(ADMINS, deps);

    expect(deps.ask).toHaveBeenCalledOnce();
    expect(deps.ask).toHaveBeenCalledWith(
      "Combien de cahiers ?",
      [],
      "Camille",
    );
    expect(repliedTo(deps)).toEqual([`${ADMIN_ROOM} reply-$admin`]);
    expect(vi.mocked(deps.send).mock.calls[0]?.[1]).toEqual({
      msgtype: "m.text",
      body: "12 cahiers.",
      format: "org.matrix.custom.html",
      formatted_body: "<p>12 cahiers.</p>",
      "m.mentions": {},
    });
  });

  it("sans admin, la conversation reste un salon hors liste", async () => {
    const deps = fakeDeps("s1", [
      batch("s2", { events: [said(ADMIN_ROOM, ADMIN, "$admin")] }),
    ]);

    await runBot({ ...ADMINS, adminIds: new Set() }, deps);

    expect(deps.ask).not.toHaveBeenCalled();
    expect(deps.directRooms).not.toHaveBeenCalled();
  });

  it("une conversation créée pour une demande compte dès le lot suivant", async () => {
    const created = "!nouveau-prive:matrix.test";
    const deps = fakeDeps("s1", [
      batch("s2", { invites: [invite("!nord:matrix.test")] }),
      batch("s3", { events: [said(created, ADMIN, "$admin")] }),
    ]);
    deps.directRooms = vi.fn(async () => ({}));

    await runBot(ADMINS, deps);

    expect(deps.createDirectRoom).toHaveBeenCalledWith(ADMIN);
    expect(repliedTo(deps)).toEqual([
      expect.stringMatching(new RegExp(`^${created} room-request-s2-`)),
      `${created} reply-$admin`,
    ]);
  });
});
