// @vitest-environment happy-dom
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { afterEach, expect, it, vi } from "vitest";
import { type Mounted, click, mount, unmount } from "@/test/dom";
import { SearchErrorBoundary } from "./search-error-boundary";

vi.mock("next/navigation", () => ({}));

let mounted: Mounted;
let failing = true;

afterEach(() => unmount(mounted));

function Content() {
  if (failing) throw new Error("délai dépassé");
  return <p>12 pages</p>;
}

it("remplace les seuls résultats, puis redemande leur rendu au serveur", async () => {
  const log = vi.spyOn(console, "error").mockReturnValue();
  const refresh = vi.fn(() => {
    failing = false;
  });
  const router = {
    refresh,
    bfcacheId: "",
    back: vi.fn(),
    forward: vi.fn(),
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  };
  mounted = await mount(
    <AppRouterContext value={router}>
      <p>Formulaire</p>
      <SearchErrorBoundary>
        <Content />
      </SearchErrorBoundary>
    </AppRouterContext>,
  );

  expect(mounted.container.textContent).toContain("Formulaire");
  expect(mounted.container.textContent).toContain(
    "La recherche n’a pas abouti",
  );
  const button = mounted.container.querySelector("button");
  if (button === null) throw new Error("bouton absent");
  await click(button);

  expect(refresh).toHaveBeenCalledOnce();
  expect(mounted.container.textContent).toBe("Formulaire12 pages");
  log.mockRestore();
});
