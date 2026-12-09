import { describe, expect, it, vi } from "vitest";
import { shareLink } from "./share-link";

const URL = "https://example.test/search?place=25462";

describe("shareLink", () => {
  it("ouvre la feuille de partage du système", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    const writeText = vi.fn();

    await expect(
      shareLink({ share, clipboard: { writeText } }, "Titre", URL),
    ).resolves.toBe("shared");
    expect(share).toHaveBeenCalledWith({ title: "Titre", url: URL });
    expect(writeText).not.toHaveBeenCalled();
  });

  it("ne copie rien quand l'utilisateur ferme la feuille", async () => {
    const share = vi
      .fn()
      .mockRejectedValue(new DOMException("annulé", "AbortError"));
    const writeText = vi.fn();

    await expect(
      shareLink({ share, clipboard: { writeText } }, "Titre", URL),
    ).resolves.toBe("shared");
    expect(writeText).not.toHaveBeenCalled();
  });

  it("copie le lien sans feuille de partage, ou si elle échoue", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);

    await expect(
      shareLink({ clipboard: { writeText } }, "T", URL),
    ).resolves.toBe("copied");
    await expect(
      shareLink(
        {
          share: vi.fn().mockRejectedValue(new Error("refus")),
          clipboard: { writeText },
        },
        "T",
        URL,
      ),
    ).resolves.toBe("copied");
    expect(writeText).toHaveBeenCalledWith(URL);
  });

  it("échoue sans presse-papiers utilisable", async () => {
    await expect(shareLink({}, "T", URL)).resolves.toBe("failed");
    await expect(
      shareLink(
        { clipboard: { writeText: vi.fn().mockRejectedValue(new Error("x")) } },
        "T",
        URL,
      ),
    ).resolves.toBe("failed");
  });
});
