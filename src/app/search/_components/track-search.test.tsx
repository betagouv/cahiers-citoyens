// @vitest-environment happy-dom
import { afterEach, expect, it } from "vitest";
import type { MatomoCommand } from "@/lib/matomo";
import { type Mounted, mount, unmount } from "@/test/dom";
import { TrackSearch } from "./track-search";

let mounted: Mounted;

afterEach(() => {
  unmount(mounted);
  delete window._paq;
});

it("transmet la recherche à Matomo sans rien afficher", async () => {
  history.replaceState(null, "", "/search?place=42&q=gaston");
  const queue: MatomoCommand[] = [];
  window._paq = queue;

  mounted = await mount(
    <TrackSearch
      report={{
        kind: "keyword",
        key: "/search?place=42&q=gaston",
        keyword: "(mot rare ou inconnu)",
        source: "all",
        resultCount: 0,
        filters: [],
      }}
    />,
  );

  expect(mounted.container.innerHTML).toBe("");
  expect(queue).toContainEqual([
    "trackSiteSearch",
    "(mot rare ou inconnu)",
    "Toutes les sources",
    0,
  ]);
  expect(JSON.stringify(queue)).not.toContain("gaston");
});
