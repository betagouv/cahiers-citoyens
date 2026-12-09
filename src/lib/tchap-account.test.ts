import { describe, expect, it, vi } from "vitest";
import type { Fetch } from "./tchap";
import {
  fetchEvent,
  joinRoom,
  reactTo,
  setTyping,
  whoAmI,
} from "./tchap-account";

const CONFIG = {
  homeserverUrl: "https://matrix.test/",
  accessToken: "jeton-fictif",
  roomId: "!salon:matrix.test",
};

describe("whoAmI", () => {
  it("renvoie l'identifiant du compte qui détient le jeton", async () => {
    const fetch = vi.fn<Fetch>(() =>
      Promise.resolve(Response.json({ user_id: "@bot:matrix.test" })),
    );

    await expect(whoAmI(CONFIG, { fetch })).resolves.toBe("@bot:matrix.test");

    const [[url, init]] = fetch.mock.calls;
    expect(url).toBe("https://matrix.test/_matrix/client/v3/account/whoami");
    expect(init).toMatchObject({
      method: "GET",
      headers: { authorization: "Bearer jeton-fictif" },
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("lève sur une réponse en erreur, sans le jeton", async () => {
    const fetch = vi.fn<Fetch>(() =>
      Promise.resolve(new Response(null, { status: 401 })),
    );

    await expect(whoAmI(CONFIG, { fetch })).rejects.toThrow(/^Tchap en 401$/);
  });

  it.each([
    ["sans user_id", {}],
    ["avec un user_id non textuel", { user_id: 1 }],
    ["avec un corps null", null],
  ])("lève sur une réponse %s", async (_case, json) => {
    const fetch = vi.fn<Fetch>(() => Promise.resolve(Response.json(json)));

    await expect(whoAmI(CONFIG, { fetch })).rejects.toThrow(
      "Tchap : réponse whoami invalide",
    );
  });
});

describe("joinRoom", () => {
  it("rejoint le salon avec le jeton du compte de service", async () => {
    const fetch = vi.fn<Fetch>(() => Promise.resolve(Response.json({})));

    await joinRoom(CONFIG, "!autre:matrix.test", { fetch });

    const [[url, init]] = fetch.mock.calls;
    expect(url).toBe(
      "https://matrix.test/_matrix/client/v3/rooms/!autre%3Amatrix.test/join",
    );
    expect(init).toMatchObject({
      method: "POST",
      headers: {
        authorization: "Bearer jeton-fictif",
        "content-type": "application/json",
      },
      body: "{}",
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("lève sur une réponse en erreur, sans le jeton", async () => {
    const fetch = vi.fn<Fetch>(() =>
      Promise.resolve(new Response(null, { status: 403 })),
    );

    await expect(
      joinRoom(CONFIG, "!autre:matrix.test", { fetch }),
    ).rejects.toThrow(/^Tchap en 403$/);
  });
});

describe("reactTo", () => {
  it("pose la réaction sur le message", async () => {
    const fetch = vi.fn<Fetch>(() =>
      Promise.resolve(Response.json({ event_id: "$r" })),
    );

    await reactTo(CONFIG, "!autre:matrix.test", "$question", "👀", {
      fetch,
      txnId: "react-$question",
    });

    const [[url, init]] = fetch.mock.calls;
    expect(url).toBe(
      "https://matrix.test/_matrix/client/v3/rooms/!autre%3Amatrix.test/send/m.reaction/react-%24question",
    );
    expect(init).toMatchObject({
      method: "PUT",
      headers: {
        authorization: "Bearer jeton-fictif",
        "content-type": "application/json",
      },
    });
    expect(JSON.parse(String(init.body))).toEqual({
      "m.relates_to": {
        rel_type: "m.annotation",
        event_id: "$question",
        key: "👀",
      },
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("lève sur une réponse en erreur, sans le jeton", async () => {
    const fetch = vi.fn<Fetch>(() =>
      Promise.resolve(new Response(null, { status: 403 })),
    );

    await expect(
      reactTo(CONFIG, "!autre:matrix.test", "$question", "👀", {
        fetch,
        txnId: "1",
      }),
    ).rejects.toThrow(/^Tchap en 403$/);
  });
});

describe("setTyping", () => {
  it.each([
    [true, { typing: true, timeout: 30000 }],
    [false, { typing: false }],
  ])("signale l'écriture (%s)", async (typing, body) => {
    const fetch = vi.fn<Fetch>(() => Promise.resolve(Response.json({})));

    await setTyping(CONFIG, "!autre:matrix.test", "@bot:matrix.test", typing, {
      fetch,
    });

    const [[url, init]] = fetch.mock.calls;
    expect(url).toBe(
      "https://matrix.test/_matrix/client/v3/rooms/!autre%3Amatrix.test/typing/%40bot%3Amatrix.test",
    );
    expect(init).toMatchObject({
      method: "PUT",
      headers: {
        authorization: "Bearer jeton-fictif",
        "content-type": "application/json",
      },
    });
    expect(JSON.parse(String(init.body))).toEqual(body);
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("lève sur une réponse en erreur, sans le jeton", async () => {
    const fetch = vi.fn<Fetch>(() =>
      Promise.resolve(new Response(null, { status: 429 })),
    );

    await expect(
      setTyping(CONFIG, "!autre:matrix.test", "@bot:matrix.test", true, {
        fetch,
      }),
    ).rejects.toThrow(/^Tchap en 429$/);
  });
});

describe("fetchEvent", () => {
  it("relit un événement du salon", async () => {
    const fetch = vi.fn<Fetch>(() =>
      Promise.resolve(
        Response.json({
          event_id: "$racine",
          sender: "@bot:matrix.test",
          origin_server_ts: 1_765_000_000_000,
          type: "m.room.message",
          content: { msgtype: "m.text", body: "Signalement" },
        }),
      ),
    );

    await expect(
      fetchEvent(CONFIG, "!autre:matrix.test", "$racine", { fetch }),
    ).resolves.toEqual({
      eventId: "$racine",
      sender: "@bot:matrix.test",
      sentAt: new Date(1_765_000_000_000),
      content: { msgtype: "m.text", body: "Signalement" },
    });

    const [[url, init]] = fetch.mock.calls;
    expect(url).toBe(
      "https://matrix.test/_matrix/client/v3/rooms/!autre%3Amatrix.test/event/%24racine",
    );
    expect(init).toMatchObject({
      method: "GET",
      headers: { authorization: "Bearer jeton-fictif" },
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("lève sur une réponse en erreur, sans le jeton", async () => {
    const fetch = vi.fn<Fetch>(() =>
      Promise.resolve(new Response(null, { status: 404 })),
    );

    await expect(
      fetchEvent(CONFIG, "!autre:matrix.test", "$x", { fetch }),
    ).rejects.toThrow(/^Tchap en 404$/);
  });

  const VALID = {
    event_id: "$x",
    sender: "@a:matrix.test",
    origin_server_ts: 1,
    content: {},
  };

  it.each([
    ["avec un corps null", null],
    ["sans event_id", { ...VALID, event_id: undefined }],
    ["sans expéditeur", { ...VALID, sender: 3 }],
    ["sans date", { ...VALID, origin_server_ts: "1" }],
    ["avec un contenu en liste", { ...VALID, content: [] }],
    ["avec un contenu null", { ...VALID, content: null }],
  ])("lève sur un événement %s", async (_case, json) => {
    const fetch = vi.fn<Fetch>(() => Promise.resolve(Response.json(json)));

    await expect(
      fetchEvent(CONFIG, "!autre:matrix.test", "$x", { fetch }),
    ).rejects.toThrow("Tchap : événement invalide");
  });
});
