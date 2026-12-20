import { expect, it } from "vitest";
import { formatNumber } from "@/lib/format";
import { countsInSource, keywordCountLabels } from "./keyword-suggestion";

it.each([
  [{ pageCount: 7, contributionCount: 0, reportCount: 0 }, ["7 pages"]],
  [{ pageCount: 0, contributionCount: 1, reportCount: 0 }, ["1 contribution"]],
  [{ pageCount: 0, contributionCount: 0, reportCount: 1 }, ["1 compte rendu"]],
  [
    { pageCount: 1, contributionCount: 1340, reportCount: 2 },
    ["1 page", `${formatNumber(1340)} contributions`, "2 comptes rendus"],
  ],
])("%j s'écrit %j", (counts, labels) => {
  expect(keywordCountLabels(counts)).toEqual(labels);
});

it.each([
  ["all", { pageCount: 3, contributionCount: 24, reportCount: 1 }],
  ["notebooks", { pageCount: 3, contributionCount: 0, reportCount: 0 }],
  ["contributions", { pageCount: 0, contributionCount: 24, reportCount: 0 }],
  ["reports", { pageCount: 0, contributionCount: 0, reportCount: 1 }],
] as const)("en source %s, un lieu compte %j", (source, expected) => {
  expect(
    countsInSource(
      { pageCount: 3, contributionCount: 24, reportCount: 1 },
      source,
    ),
  ).toEqual(expected);
});

it("annonce les seuls comptes rendus d'un lieu en source comptes rendus", () => {
  expect(
    keywordCountLabels(
      countsInSource(
        { pageCount: 0, contributionCount: 24, reportCount: 1 },
        "reports",
      ),
    ),
  ).toEqual(["1 compte rendu"]);
});
