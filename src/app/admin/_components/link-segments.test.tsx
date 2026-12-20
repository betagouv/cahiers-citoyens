// @vitest-environment happy-dom
import { expect, it, vi } from "vitest";
import { click, mount, unmount } from "@/test/dom";
import { LinkSegments } from "./link-segments";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

it("coche le segment actif et suit l'adresse du segment choisi", async () => {
  const mounted = await mount(
    <LinkSegments
      legend="Période"
      segments={[
        { label: "7 jours", href: "/a?periode=7", active: true },
        { label: "30 jours", href: "/a?periode=30", active: false },
      ]}
    />,
  );
  const [first, second] = mounted.container.querySelectorAll("input");
  expect(first.checked).toBe(true);
  expect(mounted.container.querySelector("legend")?.textContent).toBe(
    "Période",
  );

  await click(second);

  expect(push).toHaveBeenCalledWith("/a?periode=30");
  expect(second.checked).toBe(true);
  expect(first.checked).toBe(false);
  unmount(mounted);
});
