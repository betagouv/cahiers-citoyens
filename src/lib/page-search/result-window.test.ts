import { describe, expect, it } from "vitest";
import { resultWindow, totalResults } from "./result-window";

const counts = { notebooks: 7, contributions: 186, reports: 1 };

describe("resultWindow", () => {
  it("fills the first screen with notebook pages, then contributions", () => {
    expect(resultWindow(counts, 1, 10)).toEqual([
      { segment: "notebooks", offset: 0, limit: 7 },
      { segment: "contributions", offset: 0, limit: 3 },
    ]);
  });

  it("continues the contributions where the previous screen stopped", () => {
    expect(resultWindow(counts, 2, 10)).toEqual([
      { segment: "contributions", offset: 3, limit: 10 },
    ]);
  });

  it("ends the last screen with the meeting reports", () => {
    expect(resultWindow(counts, 20, 10)).toEqual([
      { segment: "contributions", offset: 183, limit: 3 },
      { segment: "reports", offset: 0, limit: 1 },
    ]);
  });

  it("skips an empty segment", () => {
    expect(
      resultWindow({ notebooks: 0, contributions: 0, reports: 4 }, 1, 10),
    ).toEqual([{ segment: "reports", offset: 0, limit: 4 }]);
  });

  it("returns nothing past the last screen", () => {
    expect(resultWindow(counts, 21, 10)).toEqual([]);
  });

  it("spans all three segments on a long screen", () => {
    expect(
      resultWindow({ notebooks: 2, contributions: 3, reports: 1 }, 1, 50),
    ).toEqual([
      { segment: "notebooks", offset: 0, limit: 2 },
      { segment: "contributions", offset: 0, limit: 3 },
      { segment: "reports", offset: 0, limit: 1 },
    ]);
  });
});

describe("totalResults", () => {
  it("adds the three segments", () => {
    expect(totalResults(counts)).toBe(194);
  });
});
