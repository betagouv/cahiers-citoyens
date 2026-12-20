import { expect, it } from "vitest";
import { countOccurrences, keywordExcerpt } from "./keyword-excerpt";

const WORDS = new Set(["retraite", "retraites"]);

function numbered(from: number, to: number): string {
  return Array.from({ length: to - from + 1 }, (_, i) => `m${from + i}`).join(
    " ",
  );
}

it("garde douze mots de part et d'autre du mot trouvé", () => {
  const text = `${numbered(1, 20)} retraite, ${numbered(21, 40)}`;

  expect(keywordExcerpt(text, WORDS)).toBe(
    `[…] ${numbered(9, 20)} retraite, ${numbered(21, 32)} […]`,
  );
});

it("fusionne deux passages qui se touchent, coupe les autres", () => {
  const text = `Les retraites ${numbered(1, 5)} retraite ${numbered(6, 40)} retraite fin`;

  expect(keywordExcerpt(text, WORDS)).toBe(
    `Les retraites ${numbered(1, 5)} retraite ${numbered(6, 17)} […] ${numbered(29, 40)} retraite fin`,
  );
});

it("garde un passage masqué entier", () => {
  expect(
    keywordExcerpt("Je m’appelle [Nom 1] et je pars à la retraite.", WORDS),
  ).toBe("Je m’appelle [Nom 1] et je pars à la retraite.");
});

it("s'arrête après une soixantaine de mots", () => {
  const text = Array.from(
    { length: 10 },
    (_, i) => `retraite ${numbered(i * 30, i * 30 + 29)}`,
  ).join(" ");

  const excerpt = keywordExcerpt(text, WORDS);

  expect(excerpt.match(/retraite/g)).toHaveLength(3);
  expect(excerpt.endsWith(" […]")).toBe(true);
});

it("montre le début d'un texte sans mot trouvé, et rien d'un texte vide", () => {
  expect(keywordExcerpt(numbered(1, 30), WORDS)).toBe(`${numbered(1, 24)} […]`);
  expect(keywordExcerpt("Court.", new Set())).toBe("Court.");
  expect(keywordExcerpt("  ", WORDS)).toBe("");
});

it("compte les occurrences des mots trouvés", () => {
  expect(countOccurrences("Retraite, retraites et retraité.", WORDS)).toBe(2);
  expect(countOccurrences("Rien.", WORDS)).toBe(0);
});
