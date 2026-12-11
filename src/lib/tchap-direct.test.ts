import { describe, expect, it, vi } from "vitest";
import type { Fetch } from "./tchap";
import {
  createDirectRoom,
  fetchDirectRooms,
  saveDirectRooms,
} from "./tchap-direct";

const ACCOUNT = {
  homeserverUrl: "https://matrix.test/",
  accessToken: "jeton-fictif",
};
const BOT = "@bot:matrix.test";
const DIRECT_URL =
  "https://matrix.test/_matrix/client/v3/user/%40bot%3Amatrix.test/account_data/m.direct";

function answering(response: Response) {
  return vi.fn<Fetch>(() => Promise.resolve(response));
}

describe("fetchDirectRooms", () => {
  it("lit la liste m.direct du compte, sans ce qui n'est pas un salon", async () => {
    const fetch = answering(
      Response.json({
        "@admin:matrix.test": ["!a:matrix.test", 3],
        "@autre:matrix.test": "!b:matrix.test",
      }),
    );

    await expect(fetchDirectRooms(ACCOUNT, BOT, { fetch })).resolves.toEqual({
      "@admin:matrix.test": ["!a:matrix.test"],
      "@autre:matrix.test": [],
    });
    const [[url, init]] = fetch.mock.calls;
    expect(url).toBe(DIRECT_URL);
    expect(init).toMatchObject({
      method: "GET",
      headers: { authorization: "Bearer jeton-fictif" },
    });
  });

  it("rend une liste vide sans conversation privée (404) ou mal formée", async () => {
    await expect(
      fetchDirectRooms(ACCOUNT, BOT, {
        fetch: answering(new Response(null, { status: 404 })),
      }),
    ).resolves.toEqual({});
    await expect(
      fetchDirectRooms(ACCOUNT, BOT, { fetch: answering(Response.json([])) }),
    ).resolves.toEqual({});
  });

  it("lève sur une autre erreur, sans le jeton", async () => {
    await expect(
      fetchDirectRooms(ACCOUNT, BOT, {
        fetch: answering(new Response(null, { status: 500 })),
      }),
    ).rejects.toThrow(/^Tchap en 500$/);
  });
});

describe("saveDirectRooms", () => {
  it("remplace la liste m.direct du compte", async () => {
    const fetch = answering(Response.json({}));

    await saveDirectRooms(
      ACCOUNT,
      BOT,
      { "@admin:matrix.test": ["!a:matrix.test"] },
      { fetch },
    );

    const [[url, init]] = fetch.mock.calls;
    expect(url).toBe(DIRECT_URL);
    expect(init).toMatchObject({
      method: "PUT",
      body: '{"@admin:matrix.test":["!a:matrix.test"]}',
    });
  });

  it("lève sur une erreur", async () => {
    await expect(
      saveDirectRooms(
        ACCOUNT,
        BOT,
        {},
        {
          fetch: answering(new Response(null, { status: 403 })),
        },
      ),
    ).rejects.toThrow(/^Tchap en 403$/);
  });
});

describe("createDirectRoom", () => {
  it("crée une conversation privée chiffrée où l'admin est invité", async () => {
    const fetch = answering(Response.json({ room_id: "!prive:matrix.test" }));

    await expect(
      createDirectRoom(ACCOUNT, "@admin:matrix.test", { fetch }),
    ).resolves.toBe("!prive:matrix.test");
    const [[url, init]] = fetch.mock.calls;
    expect(url).toBe("https://matrix.test/_matrix/client/v3/createRoom");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      is_direct: true,
      preset: "trusted_private_chat",
      invite: ["@admin:matrix.test"],
      initial_state: [
        {
          type: "m.room.encryption",
          state_key: "",
          content: { algorithm: "m.megolm.v1.aes-sha2" },
        },
      ],
    });
  });

  it("lève sur une erreur ou une réponse sans salon", async () => {
    await expect(
      createDirectRoom(ACCOUNT, "@admin:matrix.test", {
        fetch: answering(new Response(null, { status: 403 })),
      }),
    ).rejects.toThrow(/^Tchap en 403$/);
    await expect(
      createDirectRoom(ACCOUNT, "@admin:matrix.test", {
        fetch: answering(Response.json({})),
      }),
    ).rejects.toThrow("Tchap : réponse de création de salon invalide");
  });
});
