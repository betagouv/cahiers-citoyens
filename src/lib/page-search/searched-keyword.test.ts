import { beforeEach, expect, it, vi } from "vitest";
import { correctKeyword } from "./correct-keyword";
import { searchedKeyword } from "./searched-keyword";

vi.mock("./correct-keyword", () => ({ correctKeyword: vi.fn() }));

beforeEach(() => {
  vi.mocked(correctKeyword).mockReset();
});

it("cherche la correction, ou la saisie quand il n'y en a pas", async () => {
  vi.mocked(correctKeyword).mockResolvedValueOnce("éducation");
  await expect(searchedKeyword("educaton", false)).resolves.toBe("éducation");

  vi.mocked(correctKeyword).mockResolvedValueOnce(undefined);
  await expect(searchedKeyword("retraite", false)).resolves.toBe("retraite");
});

it("ne corrige ni une recherche exacte ni une saisie vide", async () => {
  await expect(searchedKeyword("educaton", true)).resolves.toBe("educaton");
  await expect(searchedKeyword("", false)).resolves.toBe("");
  expect(correctKeyword).not.toHaveBeenCalled();
});
