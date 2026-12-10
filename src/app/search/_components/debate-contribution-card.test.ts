import { describe, expect, it } from "vitest";
import { groupAnswers } from "./debate-contribution-card";

function open(question: string) {
  return { question, text: "…", choices: [] };
}

function closed(question: string) {
  return { question, text: null, choices: ["Non"] };
}

describe("groupAnswers", () => {
  it("colle une réponse à choix à la réponse qui la suit", () => {
    expect(
      groupAnswers([
        open("A"),
        closed("B ?"),
        open("Si non, C"),
        closed("D ?"),
        closed("E ?"),
        open("F"),
        open("G"),
      ]).map((group) => group.map(({ question }) => question)),
    ).toEqual([["A"], ["B ?", "Si non, C"], ["D ?", "E ?", "F"], ["G"]]);
  });
});
