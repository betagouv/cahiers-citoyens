import { expect, it } from "vitest";
import { withoutHash } from "./without-hash";

it("retire l'ancre, et elle seule", () => {
  expect(withoutHash("https://site.example/faq?a=1#b#c")).toBe(
    "https://site.example/faq?a=1",
  );
  expect(withoutHash("https://site.example/faq")).toBe(
    "https://site.example/faq",
  );
});
