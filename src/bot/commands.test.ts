import { describe, expect, it } from "vitest";
import { parseCommand } from "./commands";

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
