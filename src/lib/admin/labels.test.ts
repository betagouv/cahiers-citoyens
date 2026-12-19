import { expect, it } from "vitest";
import { formatDateTime } from "./labels";

it("donne la date et l'heure de Paris", () => {
  expect(formatDateTime(new Date("2026-12-09T10:00:00Z"))).toBe(
    "09/12/2026 11:00",
  );
});
