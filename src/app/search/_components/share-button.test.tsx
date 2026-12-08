// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { type Mounted, mount, unmount } from "@/test/dom";
import { ShareButton } from "./share-button";

let mounted: Mounted;

afterEach(() => {
  unmount(mounted);
  vi.unstubAllGlobals();
});

it("copie le lien de la page et l'annonce", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  mounted = await mount(<ShareButton title="Cahiers de Pontarlier" />);
  const button = mounted.container.querySelector("button");

  await act(async () => {
    button?.click();
    await Promise.resolve();
  });

  expect(button?.textContent).toBe("Partager");
  expect(writeText).toHaveBeenCalledWith(window.location.href);
  expect(mounted.container.querySelector('[role="status"]')?.textContent).toBe(
    "Lien copié dans le presse-papiers.",
  );
});
