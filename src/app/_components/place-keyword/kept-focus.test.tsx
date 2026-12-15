// @vitest-environment happy-dom
import { useRef } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { type Mounted, mount, unmount } from "@/test/dom";
import { keepFocus, useKeptFocus } from "./kept-focus";

let opened: Mounted[] = [];

function Fields() {
  const box = useRef<HTMLDivElement>(null);
  useKeptFocus(box);
  return (
    <form>
      <div ref={box} />
      <button id="t-source" type="button" />
      <button id="t-theme" type="button" />
    </form>
  );
}

async function open(): Promise<Mounted> {
  const mounted = await mount(<Fields />);
  opened.push(mounted);
  return mounted;
}

function button({ container }: Mounted, id: string) {
  const element = container.querySelector(`#${id}`);
  if (!(element instanceof HTMLElement)) throw new Error(`${id} absent`);
  return element;
}

beforeEach(() => {
  opened = [];
});

afterEach(() => {
  opened.forEach(unmount);
});

it("rend le focus au même champ du formulaire recréé, une seule fois", async () => {
  const before = await open();
  button(before, "t-theme").focus();
  keepFocus();
  // Next garde l'ancienne page dans le document, masquée.
  const after = await open();
  expect(document.activeElement).toBe(button(after, "t-theme"));

  button(after, "t-theme").blur();
  await open();
  expect(document.activeElement).toBe(document.body);
});

it("laisse le focus que l'utilisateur a posé ailleurs", async () => {
  const before = await open();
  button(before, "t-theme").focus();
  keepFocus();
  button(before, "t-source").focus();

  await open();

  expect(document.activeElement).toBe(button(before, "t-source"));
});

it("ne cherche pas un champ que le nouveau formulaire n'a pas", async () => {
  const other = document.createElement("button");
  other.id = "ailleurs";
  document.body.append(other);
  other.focus();
  keepFocus();

  await open();

  expect(document.activeElement).toBe(other);
  other.remove();
});

it("ne retient rien quand le document n'a pas d'élément actif", async () => {
  const active = vi.spyOn(document, "activeElement", "get");
  active.mockReturnValue(null);
  keepFocus();
  active.mockRestore();

  await open();

  expect(document.activeElement).toBe(document.body);
});
