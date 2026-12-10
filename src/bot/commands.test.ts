import { describe, expect, it } from "vitest";
import { parseCommand, parseMention } from "./commands";

describe("parseCommand", () => {
  it.each([
    "@bot masque",
    "Masquer cette page",
    "MASQUEZ-la",
    "cache la page",
    "dépublie",
    "Dépubliez cette page",
  ])("lit « %s » comme un masquage", (body) => {
    expect(parseCommand(body)).toBe("hide");
  });

  it.each([
    "@bot démasque",
    "Demasquer",
    "DÉMASQUE la page",
    "remets en ligne",
    "remets-la en ligne",
    "remettre la page en ligne",
    "réaffiche",
  ])("lit « %s » comme une remise en ligne", (body) => {
    expect(parseCommand(body)).toBe("show");
  });

  it.each(["Bonjour", "@bot es-tu là ?", "en ligne ?", "remets du café"])(
    "ne lit aucune commande dans « %s »",
    (body) => {
      expect(parseCommand(body)).toBeUndefined();
    },
  );
});

describe("parseMention", () => {
  it.each(["", " ", "!", "…"])("ne lit rien dans « %s »", (text) => {
    expect(parseMention(text)).toEqual({ kind: "empty" });
  });

  it.each(["Hello", "bonjour !", "Salut Doli", "coucou", "Bonsoir."])(
    "répond par l'aide à la salutation « %s »",
    (text) => {
      expect(parseMention(text)).toEqual({ kind: "empty" });
    },
  );

  it("garde une question qui commence par une salutation", () => {
    expect(parseMention("Bonjour, combien de cahiers ?")).toEqual({
      kind: "question",
      question: "Bonjour, combien de cahiers ?",
    });
  });

  it("lit une commande", () => {
    expect(parseMention("masque cette page")).toEqual({
      kind: "command",
      command: "hide",
    });
  });

  it.each([
    "quelles communes ont le plus de pages masquées",
    "Combien de pages masquées",
    "des pages masquées hier ?",
    "Bonjour, des pages masquées ?",
  ])("lit « %s » comme une question", (text) => {
    expect(parseMention(` ${text} `)).toEqual({
      kind: "question",
      question: text,
    });
  });
});
