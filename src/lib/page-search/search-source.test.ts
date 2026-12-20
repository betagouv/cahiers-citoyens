import { describe, expect, it } from "vitest";
import {
  includesNotebooks,
  includesPart,
  parseSearchSource,
} from "./search-source";

describe("parseSearchSource", () => {
  it("garde une source connue", () => {
    expect(parseSearchSource("notebooks")).toBe("notebooks");
    expect(parseSearchSource("contributions")).toBe("contributions");
    expect(parseSearchSource("reports")).toBe("reports");
  });

  it("cherche partout sans source ou avec une source inconnue", () => {
    expect(parseSearchSource("")).toBe("all");
    expect(parseSearchSource("archives")).toBe("all");
    expect(parseSearchSource("debate")).toBe("all");
  });
});

describe("includesNotebooks", () => {
  it("montre les cahiers dans toutes les sources ou les cahiers seuls", () => {
    expect(includesNotebooks("all")).toBe(true);
    expect(includesNotebooks("notebooks")).toBe(true);
    expect(includesNotebooks("contributions")).toBe(false);
    expect(includesNotebooks("reports")).toBe(false);
  });
});

describe("includesPart", () => {
  it("montre une part dans toutes les sources ou dans la sienne seule", () => {
    expect(includesPart("all", "reports")).toBe(true);
    expect(includesPart("reports", "reports")).toBe(true);
    expect(includesPart("contributions", "reports")).toBe(false);
    expect(includesPart("notebooks", "contributions")).toBe(false);
  });
});
