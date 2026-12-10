import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AlbertClient } from "../albert";
import { getAlbert } from "./albert-config";
import { searchByVector, searchFullText } from "./retrieval";
import {
  CANDIDATE_COUNT,
  MAX_QUESTION_LENGTH,
  PASSAGE_COUNT,
  type SearchOutcome,
  parseQuestion,
  searchNotebooks,
} from "./search";

vi.mock("./retrieval", () => ({
  searchFullText: vi.fn(),
  searchByVector: vi.fn(),
}));
vi.mock("./albert-config", () => ({
  getAlbert: vi.fn(),
}));

const QUESTION = "plus de médecin";
const VECTOR = [0.1, 0.2];

function passage(id: number) {
  return {
    id,
    notebookId: `notebook-${id}`,
    page: id,
    content: `Passage ${id}`,
  };
}

function fakeAlbert() {
  const albert = {
    embed: vi.fn<AlbertClient["embed"]>().mockResolvedValue([VECTOR]),
    rerank: vi.fn<AlbertClient["rerank"]>().mockResolvedValue([]),
    chat: vi.fn<AlbertClient["chat"]>(),
  };
  vi.mocked(getAlbert).mockReturnValue(albert);
  return albert;
}

function found(outcome: SearchOutcome) {
  if (outcome.status !== "found") {
    throw new Error(`statut ${outcome.status} au lieu de found`);
  }
  return outcome;
}

beforeEach(() => {
  vi.mocked(getAlbert).mockReturnValue(undefined);
  vi.mocked(searchFullText).mockResolvedValue([]);
  vi.mocked(searchByVector).mockResolvedValue([]);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("parseQuestion", () => {
  it("normalise les espaces", () => {
    expect(parseQuestion("  plus de   médecin\n au village ")).toBe(
      "plus de médecin au village",
    );
    expect(parseQuestion(["a", "b"])).toBe("a");
  });

  it("renvoie une chaîne vide sans question", () => {
    expect(parseQuestion(undefined)).toBe("");
    expect(parseQuestion("   ")).toBe("");
  });

  it("borne la longueur", () => {
    expect(parseQuestion("x".repeat(2000))).toHaveLength(MAX_QUESTION_LENGTH);
  });
});

describe("searchNotebooks", () => {
  it("renvoie les passages reclassés tels quels, sans rien rédiger", async () => {
    const albert = fakeAlbert();
    albert.rerank.mockResolvedValue([
      { index: 1, relevanceScore: 0.9 },
      { index: 0, relevanceScore: 0.5 },
      { index: 2, relevanceScore: 0.001 },
    ]);
    vi.mocked(searchFullText).mockResolvedValue([passage(1), passage(2)]);
    vi.mocked(searchByVector).mockResolvedValue([passage(3), passage(1)]);

    const outcome = await searchNotebooks(QUESTION);

    expect(outcome).toEqual({
      status: "found",
      passages: [passage(3), passage(1)],
      notices: [],
    });
    expect(albert.embed).toHaveBeenCalledWith([QUESTION]);
    expect(searchFullText).toHaveBeenCalledWith(QUESTION, CANDIDATE_COUNT);
    expect(searchByVector).toHaveBeenCalledWith(VECTOR, CANDIDATE_COUNT);
    expect(albert.rerank).toHaveBeenCalledWith(
      QUESTION,
      ["Passage 1", "Passage 3", "Passage 2"],
      PASSAGE_COUNT,
    );
    expect(albert.chat).not.toHaveBeenCalled();
  });

  it("sans Albert, cherche les mots seuls et renvoie les premiers passages", async () => {
    vi.mocked(searchFullText).mockResolvedValue(
      Array.from({ length: PASSAGE_COUNT + 2 }, (_, i) => passage(i + 1)),
    );

    const outcome = found(await searchNotebooks(QUESTION));

    expect(searchByVector).not.toHaveBeenCalled();
    expect(outcome.notices).toEqual([]);
    expect(console.warn).toHaveBeenCalledWith(
      "Recherche : ALBERT_API_KEY absente, recherche par les mots seulement",
    );
    expect(outcome.passages).toEqual(
      Array.from({ length: PASSAGE_COUNT }, (_, i) => passage(i + 1)),
    );
  });

  it("se replie sur le plein texte si l'embedding échoue", async () => {
    const albert = fakeAlbert();
    albert.embed.mockRejectedValue(new Error("x"));
    vi.mocked(searchFullText).mockResolvedValue([passage(1)]);

    const outcome = found(await searchNotebooks(QUESTION));

    expect(searchByVector).not.toHaveBeenCalled();
    expect(albert.rerank).not.toHaveBeenCalled();
    expect(outcome.notices).toEqual([
      "La recherche par le sens est momentanément indisponible : seuls les mots de la question ont été cherchés.",
    ]);
    expect(console.error).toHaveBeenCalledWith(
      "Recherche : embedding en échec",
      expect.any(Error),
    );
  });

  it("ne trouve rien sans aucun candidat", async () => {
    fakeAlbert();

    await expect(searchNotebooks(QUESTION)).resolves.toEqual({
      status: "no-results",
      notices: [],
    });
  });

  it("ne trouve rien quand aucun passage n'atteint le seuil de pertinence", async () => {
    const albert = fakeAlbert();
    albert.rerank.mockResolvedValue([{ index: 0, relevanceScore: 0.0005 }]);
    vi.mocked(searchByVector).mockResolvedValue([passage(1)]);

    await expect(searchNotebooks(QUESTION)).resolves.toEqual({
      status: "no-results",
      notices: [],
    });
  });

  it("garde l'ordre de la recherche si le reclassement échoue", async () => {
    const albert = fakeAlbert();
    albert.rerank.mockRejectedValue(new Error("x"));
    vi.mocked(searchFullText).mockResolvedValue([passage(2), passage(1)]);

    await expect(searchNotebooks(QUESTION)).resolves.toEqual({
      status: "found",
      passages: [passage(2), passage(1)],
      notices: [
        "Le reclassement des passages est momentanément indisponible : ils sont présentés dans l'ordre de la recherche.",
      ],
    });
  });
});
