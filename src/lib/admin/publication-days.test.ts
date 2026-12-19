import { expect, it } from "vitest";
import { fillDays, sinceDays } from "./publication-days";

it("complète les jours sans publication, à l'heure de Paris", () => {
  // 23 h 30 à Paris le 1er décembre : déjà le 1er, pas le 30 novembre.
  const now = new Date("2026-12-01T22:30:00Z");

  expect(
    fillDays(
      [
        { day: "2026-11-28", created: 9, replaced: 9 },
        { day: "2026-11-30", created: 2, replaced: 1 },
        { day: "2026-12-01", created: 0, replaced: 4 },
      ],
      now,
      3,
    ),
  ).toEqual([
    { day: "2026-11-29", created: 0, replaced: 0 },
    { day: "2026-11-30", created: 2, replaced: 1 },
    { day: "2026-12-01", created: 0, replaced: 4 },
  ]);
});

it("compte les jours sur le calendrier au changement d'heure", () => {
  const days = fillDays([], new Date("2026-10-26T00:30:00Z"), 3).map(
    ({ day }) => day,
  );

  expect(days).toEqual(["2026-10-24", "2026-10-25", "2026-10-26"]);
});

it("prend un jour de marge", () => {
  expect(sinceDays(new Date("2026-12-10T12:00:00Z"), 30)).toEqual(
    new Date("2026-11-10T12:00:00Z"),
  );
});
