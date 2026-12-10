import { describe, expect, it, vi } from "vitest";
import { cacheDisplayNames, firstNameOf, senderFirstName } from "./sender-name";
import { fakeDeps } from "./test-bot-deps";

describe("firstNameOf", () => {
  it.each([
    ["Camille Martin [DINUM]", "Camille"],
    ["  Jean-Éloïse Dupont [MI]", "Jean-Éloïse"],
    ["Anne-Sophie", "Anne-Sophie"],
    ["N’Dia Koné [DINUM]", "N’Dia"],
  ])("prend le premier mot de « %s »", (displayName, firstName) => {
    expect(firstNameOf(displayName)).toBe(firstName);
  });

  it.each([
    "",
    "   ",
    "[DINUM]",
    "camille.martin@exemple.fr",
    "@camille:matrix.test",
    "<b>x</b> Martin",
  ])("ne trouve pas de prénom dans « %s »", (displayName) => {
    expect(firstNameOf(displayName)).toBeUndefined();
  });
});

describe("senderFirstName", () => {
  it("demande le nom affiché du compte", async () => {
    const deps = fakeDeps("s1", []);

    expect(await senderFirstName("@camille:matrix.test", deps)).toBe("Camille");
    expect(deps.trace).toEqual([["name", "@camille:matrix.test"]]);
  });

  it("se passe du prénom et journalise un échec", async () => {
    const deps = fakeDeps("s1", []);
    deps.displayName = async () => {
      throw new Error("Tchap en 404");
    };

    expect(await senderFirstName("@camille:matrix.test", deps)).toBeUndefined();
    expect(deps.trace).toEqual([
      ["log", { event: "bot.lookup-failed", error: "Tchap en 404" }],
    ]);
  });
});

describe("cacheDisplayNames", () => {
  it("ne redemande pas un nom déjà trouvé", async () => {
    const lookup = vi.fn(async (userId: string) => `Nom de ${userId}`);
    const displayName = cacheDisplayNames(lookup);

    expect(await displayName("@a:matrix.test")).toBe("Nom de @a:matrix.test");
    expect(await displayName("@a:matrix.test")).toBe("Nom de @a:matrix.test");
    expect(await displayName("@b:matrix.test")).toBe("Nom de @b:matrix.test");
    expect(lookup.mock.calls).toEqual([["@a:matrix.test"], ["@b:matrix.test"]]);
  });

  it("redemande un nom après un échec", async () => {
    const lookup = vi
      .fn<(userId: string) => Promise<string>>()
      .mockRejectedValueOnce(new Error("Tchap en 500"))
      .mockResolvedValueOnce("Camille Martin");
    const displayName = cacheDisplayNames(lookup);

    await expect(displayName("@a:matrix.test")).rejects.toThrow("Tchap en 500");
    expect(await displayName("@a:matrix.test")).toBe("Camille Martin");
    expect(lookup).toHaveBeenCalledTimes(2);
  });
});
