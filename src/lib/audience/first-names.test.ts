import { expect, it } from "vitest";
import { mayNameSomeone } from "./first-names";

it.each([
  [["marie", "martin"], true],
  [["blanc", "Étienne"], true],
  [["marie"], false],
  [["marine", "nationale"], false],
  [["pouvoir", "achat"], false],
  [[], false],
])("%j peut nommer quelqu'un : %j", (words, expected) => {
  expect(mayNameSomeone(words)).toBe(expected);
});
