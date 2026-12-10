import { describe, expect, it } from "vitest";
import { parseSearchSource } from "./search-source";

describe("parseSearchSource", () => {
  it("garde une source connue", () => {
    expect(parseSearchSource("notebooks")).toBe("notebooks");
    expect(parseSearchSource("debate")).toBe("debate");
  });

  it("cherche partout sans source ou avec une source inconnue", () => {
    expect(parseSearchSource("")).toBe("all");
    expect(parseSearchSource("archives")).toBe("all");
  });
});
