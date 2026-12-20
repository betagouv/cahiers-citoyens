import { expect, it } from "vitest";
import { formatNumber } from "@/lib/format";
import { countsInSource, keywordCountLabels } from "./keyword-suggestion";

it.each([
  [{ pageCount: 7, contributionCount: 0 }, ["7 pages"]],
  [{ pageCount: 0, contributionCount: 1 }, ["1 contribution"]],
  [
    { pageCount: 1, contributionCount: 1340 },
    ["1 page", `${formatNumber(1340)} contributions`],
  ],
])("%j s'écrit %j", (counts, labels) => {
  expect(keywordCountLabels(counts)).toEqual(labels);
});

it.each([
  ["all", { pageCount: 3, contributionCount: 9 }],
  ["notebooks", { pageCount: 3, contributionCount: 0 }],
  ["contributions", { pageCount: 0, contributionCount: 9 }],
  ["reports", { pageCount: 0, contributionCount: 9 }],
] as const)("en source %s, un lieu compte %j", (source, expected) => {
  expect(
    countsInSource({ pageCount: 3, contributionCount: 9 }, source),
  ).toEqual(expected);
});
