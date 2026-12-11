import { describe, expect, it, vi } from "vitest";
import type { Fetch } from "./tchap";
import { joinRoom, leaveRoom } from "./tchap-account";

const CONFIG = {
  homeserverUrl: "https://matrix.test/",
  accessToken: "jeton-fictif",
};

describe("joinRoom et leaveRoom", () => {
  it("rejoint le salon avec le jeton du compte de service", async () => {
    const fetch = vi.fn<Fetch>(() => Promise.resolve(Response.json({})));

    await expect(
      joinRoom(CONFIG, "!autre:matrix.test", { fetch }),
    ).resolves.toBe("done");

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

  it("refuse l'invitation dans le salon", async () => {
    const fetch = vi.fn<Fetch>(() => Promise.resolve(Response.json({})));

    await expect(
      leaveRoom(CONFIG, "!autre:matrix.test", { fetch }),
    ).resolves.toBe("done");
    expect(fetch.mock.calls[0][0]).toBe(
      "https://matrix.test/_matrix/client/v3/rooms/!autre%3Amatrix.test/leave",
    );
  });

  it.each([403, 404])(
    "rend gone quand l'invitation a disparu (%i)",
    async (status) => {
      const fetch = vi.fn<Fetch>(() =>
        Promise.resolve(new Response(null, { status })),
      );

      await expect(
        joinRoom(CONFIG, "!autre:matrix.test", { fetch }),
      ).resolves.toBe("gone");
      await expect(
        leaveRoom(CONFIG, "!autre:matrix.test", { fetch }),
      ).resolves.toBe("gone");
    },
  );

  it("lève sur une autre réponse en erreur, sans le jeton", async () => {
    const fetch = vi.fn<Fetch>(() =>
      Promise.resolve(new Response(null, { status: 502 })),
    );

    await expect(
      joinRoom(CONFIG, "!autre:matrix.test", { fetch }),
    ).rejects.toThrow(/^Tchap en 502$/);
  });
});
