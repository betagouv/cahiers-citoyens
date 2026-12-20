import { expect, it } from "vitest";
import { broadSearchAdvice } from "./broad-search";

// Espace fine insécable des milliers.
const MANY = "Plus de 10 000 résultats. Affinez avec";

it.each([
  [
    10_001,
    "impôt",
    false,
    `${MANY} un lieu ou une expression entre guillemets.`,
  ],
  [10_001, "impôt", true, `${MANY} une expression entre guillemets.`],
  [10_001, '"il faut"', false, `${MANY} un lieu.`],
  [10_001, '"il faut"', true, undefined],
  [10_000, "impôt", false, undefined],
  [500_000, "", false, undefined],
])("%i, %j, lieu %j : %s", (total, keyword, hasPlace, expected) => {
  expect(broadSearchAdvice(total, keyword, hasPlace)).toBe(expected);
});
