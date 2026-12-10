import { describe, expect, it, vi } from "vitest";
import type { Fetch } from "./tchap";
import { downloadTchapMedia } from "./tchap-media";

const ACCOUNT = {
  homeserverUrl: "https://matrix.test/",
  accessToken: "jeton-fictif",
};

describe("downloadTchapMedia", () => {
  it("télécharge le fichier par l'API authentifiée", async () => {
    const fetch = vi.fn<Fetch>(async () => new Response("PK\u0003\u0004"));

    const bytes = await downloadTchapMedia(
      ACCOUNT,
      "mxc://matrix.test/AbC123",
      { fetch },
    );

    expect(new TextDecoder().decode(bytes)).toBe("PK\u0003\u0004");
    const [[url, init]] = fetch.mock.calls;
    expect(url).toBe(
      "https://matrix.test/_matrix/client/v1/media/download/matrix.test/AbC123",
    );
    expect(init).toMatchObject({
      method: "GET",
      headers: { authorization: "Bearer jeton-fictif" },
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("lève sur une réponse en erreur, sans le jeton", async () => {
    const fetch = vi.fn<Fetch>(
      async () => new Response("jeton-fictif", { status: 404 }),
    );

    await expect(
      downloadTchapMedia(ACCOUNT, "mxc://matrix.test/AbC123", { fetch }),
    ).rejects.toThrow(/^Tchap en 404$/);
  });

  it.each(["https://matrix.test/AbC123", "mxc://matrix.test", "mxc://a/b/c"])(
    "refuse une adresse qui n'est pas mxc:// (%s) sans appel réseau",
    async (mxcUrl) => {
      const fetch = vi.fn<Fetch>();

      await expect(
        downloadTchapMedia(ACCOUNT, mxcUrl, { fetch }),
      ).rejects.toThrow("Tchap : adresse de média invalide");
      expect(fetch).not.toHaveBeenCalled();
    },
  );
});
