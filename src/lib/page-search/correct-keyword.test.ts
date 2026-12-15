import { beforeEach, describe, expect, it, vi } from "vitest";
import { correctKeyword } from "./correct-keyword";
import { type SimilarWord, findSimilarWords } from "./similar-words";

vi.mock("./similar-words", () => ({ findSimilarWords: vi.fn() }));

const education: SimilarWord = {
  typed: "educaton",
  typedCount: 18,
  word: "éducation",
  searchWord: "education",
  stem: "educ",
  count: 60_000,
};
const ecole: SimilarWord = {
  typed: "ecolle",
  typedCount: 0,
  word: "école",
  searchWord: "ecole",
  stem: "ecol",
  count: 50_000,
};

function found(...words: SimilarWord[]) {
  vi.mocked(findSimilarWords).mockResolvedValue(words);
}

beforeEach(() => {
  vi.mocked(findSimilarWords).mockReset();
  found();
});

describe("correctKeyword", () => {
  it("corrige une faute de frappe, même présente dans le corpus (CA-03)", async () => {
    found(education);

    await expect(correctKeyword("educaton")).resolves.toBe("éducation");
    expect(findSimilarWords).toHaveBeenCalledWith(["educaton"]);
  });

  it("corrige chaque mot fautif à sa place, le reste intact", async () => {
    found(education, ecole);

    await expect(
      correctKeyword("L'EDUCATON, à l'ecolle et la mer"),
    ).resolves.toBe("L'éducation, à l'école et la mer");
    expect(findSimilarWords).toHaveBeenCalledWith(["educaton", "ecolle"]);
  });

  it("ne corrige jamais une expression entre guillemets (RG-09)", async () => {
    found(education);

    await expect(correctKeyword('"educaton"')).resolves.toBeUndefined();
    await expect(
      correctKeyword("« educaton populaire »"),
    ).resolves.toBeUndefined();
    expect(findSimilarWords).not.toHaveBeenCalled();
  });

  it("ne cherche pas de voisin à un mot court, composé ou chiffré", async () => {
    await expect(
      correctKeyword("eaux peut-être 80km 2019"),
    ).resolves.toBeUndefined();
    expect(findSimilarWords).not.toHaveBeenCalled();
  });

  it("retient la racine la plus fréquente, sous sa forme la plus fréquente", async () => {
    found(
      { ...education, word: "educations", searchWord: "educatons", count: 10 },
      { ...education, word: "education", count: 900 },
      education,
      { ...education, word: "éducatif", count: 5 },
      {
        ...education,
        word: "éducatin",
        searchWord: "educatin",
        stem: "educatin",
        count: 300,
      },
    );

    await expect(correctKeyword("educaton")).resolves.toBe("éducation");
  });

  it("garde un mot déjà assez fréquent à côté de ses voisins", async () => {
    found({ ...education, typedCount: 120, count: 59_999 });
    await expect(correctKeyword("educaton")).resolves.toBeUndefined();

    found({ ...education, typedCount: 120, count: 60_000 });
    await expect(correctKeyword("educaton")).resolves.toBe("éducation");
  });

  it("demande aussi un voisin fréquent à un mot absent du corpus", async () => {
    found({ ...ecole, count: 499 });
    await expect(correctKeyword("ecolle")).resolves.toBeUndefined();

    found({ ...ecole, count: 500 });
    await expect(correctKeyword("ecolle")).resolves.toBe("école");
  });

  it("écarte les voisins à plus d'une faute ou qui ne sont pas des mots", async () => {
    found(
      { ...education, word: "éducative", searchWord: "educative" },
      { ...education, word: "educat.on", searchWord: "educat.on" },
    );

    await expect(correctKeyword("educaton")).resolves.toBeUndefined();
  });
});
