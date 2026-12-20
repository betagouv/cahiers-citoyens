import { describe, expect, it } from "vitest";
import { searchBreadcrumb } from "./search-breadcrumb";

const pontarlier = {
  codes: { kind: "municipality", code: "25462" },
  label: "Pontarlier (25)",
  displayName: "Pontarlier (25300)",
  pageCount: 24,
  department: { name: "Doubs", code: "25" },
} as const;

describe("searchBreadcrumb", () => {
  it("passe par le département d'une commune", () => {
    expect(searchBreadcrumb(pontarlier)).toEqual({
      segments: [{ label: "Doubs (25)", href: "/search?place=25" }],
      current: "Pontarlier (25300)",
    });
  });

  it("retire le département déjà nommé au maillon précédent", () => {
    expect(
      searchBreadcrumb({ ...pontarlier, displayName: "Pontarlier (25)" }),
    ).toEqual({
      segments: [{ label: "Doubs (25)", href: "/search?place=25" }],
      current: "Pontarlier",
    });
  });

  it("garde la précision d'une ancienne commune", () => {
    expect(
      searchBreadcrumb({
        ...pontarlier,
        displayName: "Béon (ancienne commune, aujourd’hui Culoz-Béon)",
        department: undefined,
      }),
    ).toEqual({
      segments: [],
      current: "Béon (ancienne commune, aujourd’hui Culoz-Béon)",
    });
  });

  it("nomme un département, ou la recherche sans lieu", () => {
    expect(
      searchBreadcrumb({
        codes: { kind: "departments", codes: ["25"] },
        label: "Doubs (25)",
        displayName: "Doubs (25)",
        pageCount: 300,
      }),
    ).toEqual({ segments: [], current: "Doubs (25)" });
    expect(searchBreadcrumb(undefined)).toEqual({
      segments: [],
      current: "Rechercher",
    });
  });
});
