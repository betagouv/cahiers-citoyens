import { describe, expect, it } from "vitest";
import { areOneEditApart } from "./one-edit-apart";

describe("areOneEditApart", () => {
  it.each([
    ["educaton", "education", "lettre oubliée"],
    ["ecolle", "ecole", "lettre ajoutée"],
    ["educatio", "education", "dernière lettre oubliée"],
    ["democracie", "democratie", "lettre remplacée"],
    ["populatoin", "population", "lettres inversées"],
    ["etmps", "temps", "premières lettres inversées"],
  ])("rapproche %s de %s : %s", (a, b) => {
    expect(areOneEditApart(a, b)).toBe(true);
    expect(areOneEditApart(b, a)).toBe(true);
  });

  it.each([
    ["ecole", "ecole"],
    ["romance", "roman"],
    ["paternels", "maternelle"],
    ["abcd", "cbad"],
  ])("écarte %s et %s", (a, b) => {
    expect(areOneEditApart(a, b)).toBe(false);
    expect(areOneEditApart(b, a)).toBe(false);
  });
});
