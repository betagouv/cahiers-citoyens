// @vitest-environment happy-dom
import { afterEach, expect, it } from "vitest";
import type { MatomoCommand } from "@/lib/matomo";
import { pageTracker, readPage } from "./browser-tracker";

afterEach(() => {
  delete window._paq;
});

it("lit la page avec un titre sûr, vide tant qu'il ne l'est pas", () => {
  history.replaceState(null, "", "/faq?q=gaston");
  document.title = "« gaston » à Loire (42)";
  expect(readPage()).toEqual({
    url: `${location.origin}/faq?q=gaston`,
    title: "",
  });

  document.title = "FAQ";
  expect(readPage().title).toBe("FAQ");
});

it("partage un seul suivi, qui écrit dans la file du moment", () => {
  const queue: MatomoCommand[] = [];
  window._paq = queue;

  pageTracker().enterPage({ url: `${location.origin}/faq`, title: "FAQ" });
  pageTracker().enterPage({ url: `${location.origin}/faq`, title: "FAQ" });

  expect(queue.filter(([name]) => name === "trackPageView")).toHaveLength(1);
  expect(queue).toContainEqual(["setReferrerUrl", ""]);
});
