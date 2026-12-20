// @vitest-environment happy-dom
import { expect, it, vi } from "vitest";
import { mount, unmount } from "@/test/dom";
import { BarChart } from "./bar-chart";

const loaded = vi.hoisted(() => vi.fn());
vi.mock("@gouvfr/dsfr-chart/BarChart", () => {
  loaded();
  return {};
});

it("passe les séries en JSON et charge le module du graphique", async () => {
  const mounted = await mount(
    <BarChart
      labels={["01/12", "02/12"]}
      series={[
        { name: "Nouveaux", values: [1, 2] },
        { name: "Remplacés", values: [0, 3] },
      ]}
      unit="cahiers"
      summary="6 cahiers."
    />,
  );

  const chart = mounted.container.querySelector("bar-chart");
  expect(chart?.getAttribute("x")).toBe('[["01/12","02/12"]]');
  expect(chart?.getAttribute("y")).toBe("[[1,2],[0,3]]");
  expect(chart?.getAttribute("name")).toBe('["Nouveaux","Remplacés"]');
  expect(chart?.getAttribute("stacked")).toBe("true");
  expect(mounted.container.querySelector("figcaption")?.textContent).toBe(
    "6 cahiers.",
  );
  await vi.waitFor(() => expect(loaded).toHaveBeenCalled());
  unmount(mounted);
});

it("n'empile pas une série seule", async () => {
  const mounted = await mount(
    <BarChart
      labels={["01/12"]}
      series={[{ name: "Visites", values: [4] }]}
      unit="visites"
      summary="4 visites."
    />,
  );

  expect(
    mounted.container.querySelector("bar-chart")?.hasAttribute("stacked"),
  ).toBe(false);
  unmount(mounted);
});
