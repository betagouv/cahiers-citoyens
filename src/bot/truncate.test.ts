import { describe, expect, it } from "vitest";
import { truncate } from "./truncate";

describe("truncate", () => {
  it("garde un texte assez court", () => {
    expect(truncate("abc", 3)).toBe("abc");
  });

  it("coupe un texte trop long, points de suspension compris", () => {
    expect(truncate("abcdef", 4)).toBe("abc…");
  });
});
