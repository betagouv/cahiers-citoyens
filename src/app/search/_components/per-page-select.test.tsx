// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { type Mounted, mount, unmount } from "@/test/dom";
import { PerPageSelect } from "./per-page-select";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

let mounted: Mounted;

afterEach(() => {
  unmount(mounted);
  push.mockReset();
});

const hrefs = [
  { perPage: 10, href: "/search?place=25" },
  { perPage: 20, href: "/search?place=25&per_page=20" },
] as const;

async function choose(value: string) {
  const select = mounted.container.querySelector("select");
  if (select === null) throw new Error("liste absente");
  await act(async () => {
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

it("recharge la liste au nombre choisi", async () => {
  mounted = await mount(<PerPageSelect current={10} hrefs={hrefs} />);

  expect(mounted.container.querySelector("label")?.textContent).toContain(
    "Résultats par page",
  );
  expect(
    [...mounted.container.querySelectorAll("option")].map(
      (option) => option.textContent,
    ),
  ).toEqual(["10 résultats par page", "20 résultats par page"]);

  await choose("20");

  expect(push).toHaveBeenCalledWith("/search?place=25&per_page=20");
});

it("ignore une valeur absente des choix", async () => {
  mounted = await mount(<PerPageSelect current={10} hrefs={hrefs} />);

  await choose("50");

  expect(push).not.toHaveBeenCalled();
});
