// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { mount, unmount, type Mounted } from "@/test/dom";
import { FaqSideMenu } from "./faq-side-menu";

const THEMES = [
  { id: "premier", title: "Premier thème" },
  { id: "second", title: "Second thème" },
  { id: "absent", title: "Thème sans section" },
];

let mounted: Mounted | undefined;

afterEach(() => {
  if (mounted) unmount(mounted);
  mounted = undefined;
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

// Une section dont le titre est à `top` px du haut de l'écran.
function section(id: string, top: number) {
  const element = document.createElement("section");
  element.id = id;
  vi.spyOn(element, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, top, 0, 0),
  );
  document.body.append(element);
  return element;
}

function activeTheme() {
  return mounted?.container.querySelector("[aria-current=page]")?.textContent;
}

async function fire(type: "scroll" | "resize") {
  await act(async () => {
    window.dispatchEvent(new Event(type));
    await Promise.resolve();
  });
}

it("marque le premier thème tant qu'aucun titre n'a passé le haut de l'écran", async () => {
  section("premier", 400);
  section("second", 900);
  mounted = await mount(<FaqSideMenu themes={THEMES} />);

  expect(activeTheme()).toBe("Premier thème");
  expect(
    [...mounted.container.querySelectorAll("a")].map((link) =>
      link.getAttribute("href"),
    ),
  ).toEqual(["#premier", "#second", "#absent"]);
});

it("suit le dernier thème dont le titre a passé le haut de l'écran", async () => {
  const premier = section("premier", 400);
  const second = section("second", 900);
  mounted = await mount(<FaqSideMenu themes={THEMES} />);

  vi.mocked(premier.getBoundingClientRect).mockReturnValue(
    new DOMRect(0, -500, 0, 0),
  );
  vi.mocked(second.getBoundingClientRect).mockReturnValue(
    new DOMRect(0, 10, 0, 0),
  );
  await fire("scroll");
  expect(activeTheme()).toBe("Second thème");

  vi.mocked(second.getBoundingClientRect).mockReturnValue(
    new DOMRect(0, 900, 0, 0),
  );
  await fire("resize");
  expect(activeTheme()).toBe("Premier thème");
});

it("cesse de suivre le défilement une fois démonté", async () => {
  section("premier", 400);
  mounted = await mount(<FaqSideMenu themes={THEMES} />);
  const remove = vi.spyOn(window, "removeEventListener");

  unmount(mounted);
  mounted = undefined;

  expect(remove.mock.calls.map(([type]) => type)).toEqual(["scroll", "resize"]);
});

it("n'affiche aucun thème actif sans thème", async () => {
  mounted = await mount(<FaqSideMenu themes={[]} />);

  expect(activeTheme()).toBeUndefined();
});
