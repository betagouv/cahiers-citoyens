import { describe, expect, it, vi } from "vitest";
import type { Fetch } from "./tchap";
import { fetchDisplayName } from "./tchap-profile";

const ACCOUNT = {
  homeserverUrl: "https://matrix.test/",
  accessToken: "jeton-fictif",
};

describe("fetchDisplayName", () => {
  it("renvoie le nom affiché du compte", async () => {
    const fetch = vi.fn<Fetch>(() =>
      Promise.resolve(Response.json({ displayname: " Camille Martin " })),
    );

    await expect(
      fetchDisplayName(ACCOUNT, "@camille:matrix.test", { fetch }),
    ).resolves.toBe("Camille Martin");

    const [[url, init]] = fetch.mock.calls;
    expect(url).toBe(
      "https://matrix.test/_matrix/client/v3/profile/%40camille%3Amatrix.test/displayname",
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
      fetchDisplayName(ACCOUNT, "@camille:matrix.test", { fetch }),
    ).rejects.toThrow(/^Tchap en 404$/);
  });

  it.each([{}, { displayname: "  " }, null])(
    "lève sur un profil sans nom : %j",
    async (json) => {
      const fetch = vi.fn<Fetch>(() => Promise.resolve(Response.json(json)));

      await expect(
        fetchDisplayName(ACCOUNT, "@camille:matrix.test", { fetch }),
      ).rejects.toThrow("Tchap : nom affiché absent");
    },
  );
});
