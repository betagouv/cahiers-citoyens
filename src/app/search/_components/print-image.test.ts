// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import { printImage } from "./print-image";

afterEach(() => document.querySelector("iframe")?.remove());

it("échappe le titre et l'adresse de l'image", () => {
  printImage('/a?b=1&c="2"', "Cahier <1> & 2");

  const frame = document.querySelector("iframe");
  Object.assign(frame?.contentWindow ?? {}, { print: vi.fn() });
  expect(frame?.srcdoc).toContain("<title>Cahier &lt;1&gt; &amp; 2</title>");
  expect(frame?.srcdoc).toContain(
    '<img src="/a?b=1&amp;c=&quot;2&quot;" alt="">',
  );
  expect(frame?.getAttribute("aria-hidden")).toBe("true");
  expect(frame?.tabIndex).toBe(-1);
});

it("n'imprime rien quand le cadre a été retiré avant son chargement", () => {
  printImage("/a", "Cahier 1");
  const frame = document.querySelector("iframe");
  if (frame === null) throw new Error("cadre absent");
  frame.remove();

  expect(frame.contentWindow).toBeNull();
  expect(() => frame.dispatchEvent(new Event("load"))).not.toThrow();
});
