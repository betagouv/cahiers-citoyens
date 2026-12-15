import { expect, it } from "vitest";
import { debateDescription, debateTitle } from "./debate-titles";

const theme = { theme: "ecological_transition" } as const;

it("titre l'onglet par le mot-clé, le lieu, les filtres et la page", () => {
  expect(debateTitle("hôpital", "Loire (42)", theme, 2)).toBe(
    "« hôpital » à Loire (42) dans le Grand Débat, thème «\u00a0La transition écologique\u00a0», page 2",
  );
  expect(debateTitle("hôpital", undefined, {}, 1)).toBe(
    "« hôpital » dans le Grand Débat",
  );
  expect(debateTitle("", "Loire (42)", {}, 1)).toBe("Grand Débat à Loire (42)");
  expect(debateTitle("", undefined, theme, 1)).toBe(
    "Grand Débat, thème «\u00a0La transition écologique\u00a0»",
  );
  expect(debateTitle("", undefined, {}, 1)).toBe("Rechercher");
});

it("décrit les contributions montrées", () => {
  expect(debateDescription("hôpital", "Loire (42)", theme)).toBe(
    "Les contributions au Grand Débat national de 2019 à Loire (42) qui contiennent « hôpital », thème «\u00a0La transition écologique\u00a0».",
  );
  expect(debateDescription("", undefined, {})).toBe(
    "Les contributions au Grand Débat national de 2019.",
  );
});
