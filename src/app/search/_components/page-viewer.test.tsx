// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { type Mounted, click, mount, unmount } from "@/test/dom";
import { PageViewer } from "./page-viewer";

let mounted: Mounted;

afterEach(() => unmount(mounted));

function show() {
  return mount(
    <PageViewer
      src="/notebooks/CC_A/pages/3?v=2"
      number={3}
      width={1200}
      height={1700}
      title="Cahier 1, page 3"
    />,
  );
}

function tool(name: string) {
  const button = [...mounted.container.querySelectorAll("button")].find(
    (element) => element.textContent === name,
  );
  if (button === undefined) throw new Error(`${name} absent`);
  return button;
}

function zoom() {
  return mounted.container.querySelector("output")?.textContent;
}

function imageHeight() {
  return mounted.container.querySelector("img")?.getAttribute("style");
}

function height(factor: number) {
  return `color: transparent; height: calc((100cqh - 2 * var(--viewer-padding)) * ${factor});`;
}

describe("PageViewer", () => {
  it("zoome cran par cran, de 50 % à 300 %", async () => {
    mounted = await show();
    expect(zoom()).toBe("Zoom : 100 %");
    expect(imageHeight()).toBe(height(1));

    await click(tool("Zoomer"));
    expect(zoom()).toBe("Zoom : 150 %");
    expect(imageHeight()).toBe(height(1.5));

    await click(tool("Zoomer"));
    await click(tool("Zoomer"));
    expect(zoom()).toBe("Zoom : 300 %");
    expect(tool("Zoomer").disabled).toBe(true);

    for (let step = 0; step < 5; step += 1) await click(tool("Dézoomer"));
    expect(zoom()).toBe("Zoom : 50 %");
    expect(imageHeight()).toBe(height(0.5));
    expect(tool("Dézoomer").disabled).toBe(true);
    expect(tool("Zoomer").disabled).toBe(false);
  });

  it("télécharge la page originale", async () => {
    mounted = await show();
    const link = mounted.container.querySelector("a");

    expect(link?.getAttribute("href")).toBe("/notebooks/CC_A/pages/3?v=2");
    expect(link?.getAttribute("download")).toBe("Cahier 1, page 3");
    expect(link?.textContent).toBe("Télécharger la page originale");
  });

  it("imprime la seule image, dans un cadre retiré après l'impression", async () => {
    mounted = await show();
    const print = vi.fn();
    const observer = new MutationObserver(() => {
      const view = document.querySelector("iframe")?.contentWindow;
      if (view != null) Object.assign(view, { print });
    });
    observer.observe(document.body, { childList: true });
    await click(tool("Imprimer la page originale"));
    observer.disconnect();

    const frame = document.querySelector("iframe");
    expect(frame?.srcdoc).toContain(
      "<title>Cahier 1, page 3</title><style>@page{margin:1cm}",
    );
    expect(frame?.srcdoc).toContain(
      '<img src="/notebooks/CC_A/pages/3?v=2" alt="">',
    );
    await vi.waitFor(() => expect(print).toHaveBeenCalledOnce());
    expect(document.querySelector("iframe")).not.toBeNull();

    frame?.contentWindow?.dispatchEvent(new Event("afterprint"));
    expect(document.querySelector("iframe")).toBeNull();
  });
});
