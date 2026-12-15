import { expect, it } from "vitest";
import { searchMode } from "./search-mode";

it.each([
  ["/search?in=sant%C3%A9&place=25&q=x", "theme"],
  ["/search?in=", "theme"],
  ["/search?place=25&q=retraite", "keyword"],
  ["/search?place=&q=retraite", "keyword"],
  ["/search?place=25&q=", "browse"],
  ["/search?place=&q=%3F%3F", "browse"],
  ["/search?q=pourquoi", "question"],
  ["/search", "question"],
  ["/notebooks/CC_A?q=retraite", undefined],
])("%s : %s", (path, mode) => {
  expect(searchMode(`https://site.example${path}`)).toBe(mode);
});
