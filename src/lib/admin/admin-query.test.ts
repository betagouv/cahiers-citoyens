import { describe, expect, it } from "vitest";
import { adminHref, pageCount, parseAdminQuery, sliceOf } from "./admin-query";

describe("parseAdminQuery", () => {
  it("lit la vue et les pages", () => {
    expect(
      parseAdminQuery({ vue: "handled", signalements: "3", depots: "2" }),
    ).toEqual({ vue: "handled", signalements: 3, depots: 2 });
  });

  it("ramène les valeurs inconnues aux valeurs par défaut", () => {
    expect(parseAdminQuery({ vue: "x", signalements: "-1" })).toEqual({
      vue: "open",
      signalements: 1,
      depots: 1,
    });
  });
});

describe("adminHref", () => {
  it("omet les valeurs par défaut", () => {
    expect(
      adminHref({ vue: "open", signalements: 1, depots: 1 }, "depots"),
    ).toBe("/admin#depots");
  });

  it("garde l'état des deux tableaux", () => {
    expect(
      adminHref({ vue: "handled", signalements: 2, depots: 4 }, "signalements"),
    ).toBe("/admin?vue=handled&signalements=2&depots=4#signalements");
  });
});

describe("pageCount", () => {
  it.each([
    [0, 1],
    [50, 1],
    [51, 2],
  ])("%i lignes font %i pages de 50", (total, expected) => {
    expect(pageCount(total, 50)).toBe(expected);
  });
});

it("sliceOf saute les pages précédentes", () => {
  expect(sliceOf(3, 20)).toEqual({ limit: 20, offset: 40 });
});
