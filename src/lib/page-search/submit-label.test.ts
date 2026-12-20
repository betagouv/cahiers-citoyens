import { expect, it } from "vitest";
import { submitLabel } from "./submit-label";

it.each([
  [{ status: "unknown" } as const, "Rechercher"],
  [{ status: "loading" } as const, "Voir les pages"],
  [
    { status: "known", pageCount: 0, contributionCount: 0 } as const,
    "Rechercher",
  ],
  [
    { status: "known", pageCount: 1, contributionCount: 0 } as const,
    "Voir la page",
  ],
  [
    { status: "known", pageCount: 7, contributionCount: 0 } as const,
    "Voir les 7 pages",
  ],
  [
    { status: "known", pageCount: 1896, contributionCount: 0 } as const,
    "Voir les 1 896 pages",
  ],
])("%j donne « %s »", (state, label) => {
  expect(submitLabel(state)).toBe(label);
});

it.each([
  [{ pageCount: 0, contributionCount: 1 }, "Voir la contribution"],
  [{ pageCount: 0, contributionCount: 453 }, "Voir les 453 contributions"],
  [{ pageCount: 1, contributionCount: 0 }, "Voir la page"],
  [{ pageCount: 7, contributionCount: 453 }, "Voir les 460 résultats"],
])("compte les contributions : %j donne « %s »", (counts, label) => {
  expect(submitLabel({ status: "known", ...counts }, "all")).toBe(label);
});

it.each([
  ["all", "Voir les résultats"],
  ["notebooks", "Voir les pages"],
  ["contributions", "Voir les contributions"],
  ["reports", "Voir les comptes rendus"],
] as const)(
  "annonce pendant le calcul, source %s : « %s »",
  (source, label) => {
    expect(submitLabel({ status: "loading" }, source)).toBe(label);
  },
);
