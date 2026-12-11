import { describe, expect, it, vi } from "vitest";
import type { Fetch } from "./tchap";
import {
  fetchJoinedMemberCount,
  fetchRoomMembers,
  fetchStateContent,
} from "./tchap-room";

const ACCOUNT = {
  homeserverUrl: "https://matrix.test/",
  accessToken: "jeton-fictif",
};
const ROOM = "!salon:matrix.test";

function answering(response: Response) {
  return vi.fn<Fetch>(() => Promise.resolve(response));
}

describe("fetchJoinedMemberCount", () => {
  it("lit le nombre de membres dans le résumé du salon", async () => {
    const fetch = answering(Response.json({ num_joined_members: 4 }));

    await expect(
      fetchJoinedMemberCount(ACCOUNT, ROOM, { fetch }),
    ).resolves.toBe(4);
    const [[url, init]] = fetch.mock.calls;
    expect(url).toBe(
      "https://matrix.test/_matrix/client/v1/room_summary/!salon%3Amatrix.test",
    );
    expect(init).toMatchObject({
      method: "GET",
      headers: { authorization: "Bearer jeton-fictif" },
    });
  });

  it.each([
    new Response(null, { status: 404 }),
    Response.json({ num_joined_members: "4" }),
    Response.json({ num_joined_members: 1.5 }),
    Response.json([]),
  ])("ne sait pas quand le serveur ne le dit pas", async (response) => {
    await expect(
      fetchJoinedMemberCount(ACCOUNT, ROOM, { fetch: answering(response) }),
    ).resolves.toBeUndefined();
  });
});

describe("fetchStateContent", () => {
  it("lit le contenu de l'état à la clé vide, avec le jeton du compte", async () => {
    const fetch = answering(
      Response.json({ algorithm: "m.megolm.v1.aes-sha2" }),
    );

    await expect(
      fetchStateContent(ACCOUNT, ROOM, "m.room.encryption", { fetch }),
    ).resolves.toEqual({ algorithm: "m.megolm.v1.aes-sha2" });
    const [[url, init]] = fetch.mock.calls;
    expect(url).toBe(
      "https://matrix.test/_matrix/client/v3/rooms/!salon%3Amatrix.test/state/m.room.encryption/",
    );
    expect(init).toMatchObject({
      method: "GET",
      headers: { authorization: "Bearer jeton-fictif" },
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("rend `undefined` quand le salon n'a pas cet état", async () => {
    const fetch = answering(
      Response.json({ errcode: "M_NOT_FOUND" }, { status: 404 }),
    );

    await expect(
      fetchStateContent(ACCOUNT, ROOM, "m.room.encryption", { fetch }),
    ).resolves.toBeUndefined();
  });

  it("lève sur une autre erreur ou un contenu illisible, sans le jeton", async () => {
    await expect(
      fetchStateContent(ACCOUNT, ROOM, "m.room.encryption", {
        fetch: answering(new Response(null, { status: 403 })),
      }),
    ).rejects.toThrow(/^Tchap en 403$/);
    await expect(
      fetchStateContent(ACCOUNT, ROOM, "m.room.encryption", {
        fetch: answering(Response.json([])),
      }),
    ).rejects.toThrow(/^Tchap : état de salon invalide$/);
  });
});

function member(userId: unknown, content: unknown) {
  return { type: "m.room.member", state_key: userId, content };
}

describe("fetchRoomMembers", () => {
  it("garde les membres présents et invités", async () => {
    const fetch = answering(
      Response.json({
        chunk: [
          member("@a:matrix.test", { membership: "join" }),
          member("@b:matrix.test", { membership: "invite" }),
          member("@c:matrix.test", { membership: "ban" }),
          member(3, { membership: "join" }),
          member("@d:matrix.test", null),
          "pas un événement",
        ],
      }),
    );

    await expect(fetchRoomMembers(ACCOUNT, ROOM, { fetch })).resolves.toEqual([
      { userId: "@a:matrix.test", membership: "join" },
      { userId: "@b:matrix.test", membership: "invite" },
    ]);
    const [[url, init]] = fetch.mock.calls;
    expect(url).toBe(
      "https://matrix.test/_matrix/client/v3/rooms/!salon%3Amatrix.test/members?not_membership=leave",
    );
    expect(init).toMatchObject({
      method: "GET",
      headers: { authorization: "Bearer jeton-fictif" },
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("lève sur une erreur ou une réponse illisible, sans le jeton", async () => {
    await expect(
      fetchRoomMembers(ACCOUNT, ROOM, {
        fetch: answering(new Response(null, { status: 403 })),
      }),
    ).rejects.toThrow(/^Tchap en 403$/);
    await expect(
      fetchRoomMembers(ACCOUNT, ROOM, {
        fetch: answering(Response.json({ chunk: {} })),
      }),
    ).rejects.toThrow(/^Tchap : membres invalides$/);
  });
});
