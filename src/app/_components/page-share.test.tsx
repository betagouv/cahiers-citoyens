// @vitest-environment happy-dom
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { click, mount, unmount } from "@/test/dom";
import { PageShare } from "./page-share";

afterEach(() => vi.restoreAllMocks());

it("désactive les liens de partage tant que l'adresse est inconnue", () => {
  const html = renderToStaticMarkup(<PageShare title="Titre" />);

  expect(html).toContain("Partager la page");
  expect(html).not.toContain("facebook.com/sharer.php?u=http");
});

it("partage l'adresse de la page et la copie au clic", async () => {
  const writeText = vi.fn(() => Promise.resolve());
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText },
    configurable: true,
  });
  const mounted = await mount(<PageShare title="Une page" />);
  const href = encodeURIComponent(window.location.href);
  const hrefs = [...mounted.container.querySelectorAll("a")].map((link) =>
    link.getAttribute("href"),
  );

  expect(hrefs).toEqual([
    `https://www.facebook.com/sharer.php?u=${href}`,
    `https://twitter.com/intent/post?url=${href}&text=Une%20page`,
    `https://www.linkedin.com/shareArticle?url=${href}&title=Une%20page`,
    `mailto:?subject=Une%20page&body=${href}`,
  ]);

  const copy = mounted.container.querySelector("button");
  if (!copy) throw new Error("bouton Copier absent");
  await click(copy);
  expect(writeText).toHaveBeenCalledWith(window.location.href);
  unmount(mounted);
});
