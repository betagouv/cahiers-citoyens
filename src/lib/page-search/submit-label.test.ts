import { expect, it } from "vitest";
import { submitLabel } from "./submit-label";

function known(pageCount: number, contributionCount = 0, reportCount = 0) {
  return {
    status: "known",
    pageCount,
    contributionCount,
    reportCount,
  } as const;
}

it.each([
  [{ status: "unknown" } as const, "Rechercher"],
  [{ status: "loading" } as const, "Voir les pages"],
  [known(0), "Rechercher"],
  [known(1), "Voir la page"],
  [known(7), "Voir les 7 pages"],
  [known(1896), "Voir les 1\u202f896 pages"],
])("%j donne « %s »", (state, label) => {
  expect(submitLabel(state)).toBe(label);
});

it.each([
  [known(0, 1), "Voir la contribution"],
  [known(0, 453), "Voir les 453 contributions"],
  [known(0, 0, 1), "Voir le compte rendu"],
  [known(0, 0, 12), "Voir les 12 comptes rendus"],
  [known(7, 453), "Voir les 460 résultats"],
  [known(0, 24, 1), "Voir les 25 résultats"],
])("nomme la seule part trouvée : %j donne « %s »", (state, label) => {
  expect(submitLabel(state, "all")).toBe(label);
});

it("annonce les comptes rendus d'une recherche dans les comptes rendus", () => {
  expect(submitLabel(known(0, 0, 12), "reports")).toBe(
    "Voir les 12 comptes rendus",
  );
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
