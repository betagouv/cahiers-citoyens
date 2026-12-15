// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import { type Mounted, click, mount, unmount } from "@/test/dom";
import { SearchFailure } from "./search-failure";

let mounted: Mounted;

afterEach(() => unmount(mounted));

function retryButton() {
  const button = mounted.container.querySelector("button");
  if (button === null) throw new Error("bouton absent");
  return button;
}

it("annonce l'échec et relance à la demande, le focus gardé sur la zone", async () => {
  const onRetry = vi.fn();
  mounted = await mount(
    <div role="region" tabIndex={-1}>
      <SearchFailure onRetry={onRetry} />
    </div>,
  );

  const alert = mounted.container.querySelector("[role=alert]");
  expect(alert?.querySelector("h1")?.textContent).toBe(
    "La recherche n’a pas abouti",
  );
  expect(alert?.textContent).toContain("Vos critères sont conservés.");
  expect(retryButton().textContent).toBe("Réessayer");

  await click(retryButton());

  expect(onRetry).toHaveBeenCalledOnce();
  expect(document.activeElement).toBe(
    mounted.container.querySelector("[role=region]"),
  );
});

it("relance aussi sans zone autour", async () => {
  const onRetry = vi.fn();
  mounted = await mount(<SearchFailure onRetry={onRetry} />);

  await click(retryButton());

  expect(onRetry).toHaveBeenCalledOnce();
});
