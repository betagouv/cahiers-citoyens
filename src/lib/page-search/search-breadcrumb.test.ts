import { describe, expect, it } from "vitest";
import { searchBreadcrumb } from "./search-breadcrumb";

const pontarlier = {
  codes: { kind: "municipality", code: "25462" },
  label: "Pontarlier (25)",
  displayName: "Pontarlier (25)",
  pageCount: 24,
} as const;

describe("searchBreadcrumb", () => {
  it("passe par le département d'une commune", () => {
    expect(searchBreadcrumb(pontarlier, { name: "Doubs", code: "25" })).toEqual(
      {
        segments: [{ label: "Doubs (25)", href: "/search?place=25" }],
        current: "Pontarlier",
      },
    );
  });

  it("garde la précision d'une ancienne commune", () => {
    expect(
      searchBreadcrumb(
        {
          ...pontarlier,
          displayName: "Béon (ancienne commune, aujourd’hui Culoz-Béon)",
        },
        undefined,
      ),
    ).toEqual({
      segments: [],
      current: "Béon (ancienne commune, aujourd’hui Culoz-Béon)",
    });
  });

  it("nomme un département, ou la recherche sans lieu", () => {
    expect(
      searchBreadcrumb(
        {
          codes: { kind: "departments", codes: ["25"] },
          label: "Doubs (25)",
          displayName: "Doubs (25)",
          pageCount: 300,
        },
        undefined,
      ),
    ).toEqual({ segments: [], current: "Doubs (25)" });
    expect(searchBreadcrumb(undefined, undefined)).toEqual({
      segments: [],
      current: "Rechercher",
    });
  });
});
