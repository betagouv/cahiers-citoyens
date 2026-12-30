// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from "vitest";
import { mount, unmount } from "@/test/dom";
import { SiteHeader } from "./site-header";

const segment = vi.hoisted(() => {
  const state: { current: string | null } = { current: null };
  return state;
});

vi.mock("next/navigation", () => ({
  useSelectedLayoutSegment: () => segment.current,
  useSelectedLayoutSegments: () => (segment.current ? [segment.current] : []),
}));
vi.mock("./admin-header", () => ({
  AdminHeader: () => <header>En-tête admin</header>,
}));

async function render() {
  const mounted = await mount(
    <SiteHeader
      brandTop="République Française"
      homeLinkProps={{ href: "/", title: "Accueil" }}
    />,
  );
  await vi.waitFor(() =>
    expect(mounted.container.querySelector("header")).not.toBeNull(),
  );
  const html = mounted.container.innerHTML;
  unmount(mounted);
  return html;
}

beforeEach(() => {
  segment.current = null;
});

it("montre les rubriques publiques hors de l'administration", async () => {
  const html = await render();

  expect(html).toContain("Questions fréquentes");
  expect(html).not.toContain("En-tête admin");
});

it("passe à l'en-tête de l'administration sous /admin", async () => {
  segment.current = "admin";

  const html = await render();

  expect(html).toContain("En-tête admin");
  expect(html).not.toContain("Questions fréquentes");
});
