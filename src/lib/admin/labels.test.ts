import { expect, it } from "vitest";
import {
  elapsedDays,
  firstNameOf,
  formatDateTime,
  formatDayMonth,
  formatTime,
} from "./labels";

it("donne la date et l'heure de Paris", () => {
  const date = new Date("2026-12-09T14:07:00Z");
  expect(formatDateTime(date)).toBe("09/12/2026 15:07");
  expect(formatDayMonth(date)).toBe("09/12");
  expect(formatTime(date)).toBe("15 h 07");
});

it.each([
  ["2026-12-10T09:00:00Z", "moins d’un jour"],
  ["2026-12-09T10:00:00Z", "1 jour"],
  ["2026-12-07T09:00:00Z", "3 jours"],
])("compte le temps écoulé depuis %s", (since, expected) => {
  expect(elapsedDays(new Date(since), new Date("2026-12-10T10:00:00Z"))).toBe(
    expected,
  );
});

it.each([
  ["camille.dupont@exemple.gouv.fr", "Camille"],
  ["CAMILLE@exemple.gouv.fr", "Camille"],
  ["élodie-martin@exemple.gouv.fr", "Élodie"],
  ["c.dupont@exemple.gouv.fr", undefined],
  ["admin2@exemple.gouv.fr", undefined],
])("tire le prénom de %s", (email, expected) => {
  expect(firstNameOf(email)).toBe(expected);
});
