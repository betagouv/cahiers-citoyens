import { describe, expect, it } from "vitest";
import { listHref, pageCount, parseListPage, sliceOf } from "./admin-query";

it.each([
  [{ page: "3" }, 3],
  [{ page: "-1" }, 1],
  [{}, 1],
])("parseListPage lit %j comme la page %i", (params, expected) => {
  expect(parseListPage(params)).toBe(expected);
});

describe("listHref", () => {
  it("omet la première page", () => {
    expect(listHref("/admin/depots", 1)).toBe("/admin/depots");
  });

  it("garde les autres paramètres", () => {
    expect(listHref("/admin/signalements", 2, { vue: "handled" })).toBe(
      "/admin/signalements?vue=handled&page=2",
    );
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
