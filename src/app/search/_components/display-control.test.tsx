// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { type Mounted, mount, unmount } from "@/test/dom";
import { DisplayControl } from "./display-control";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

let mounted: Mounted;

afterEach(() => {
  unmount(mounted);
  push.mockReset();
});

it("coche l'affichage courant et ouvre le lien de l'autre", async () => {
  mounted = await mount(
    <DisplayControl
      current="single"
      hrefs={{
        single: "/search?place=25462",
        continuous: "/search?place=25462&display=continuous",
      }}
    />,
  );
  const inputs = [...mounted.container.querySelectorAll("input")];
  const labels = [...mounted.container.querySelectorAll("label")];

  expect(labels.map((label) => label.textContent)).toEqual([
    "Une page par écran",
    "Pages à la suite",
  ]);
  expect(inputs.map((input) => input.checked)).toEqual([true, false]);
  expect(mounted.container.querySelector("legend")?.textContent).toBe(
    "Affichage des pages",
  );

  await act(async () => {
    inputs[1].click();
    await Promise.resolve();
  });

  expect(push).toHaveBeenCalledWith("/search?place=25462&display=continuous");
});
