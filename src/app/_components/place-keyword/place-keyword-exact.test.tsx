// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type Mounted, mount, typeInto, unmount } from "@/test/dom";
import { renderToHtml } from "@/test/render";
import { PlaceKeywordFields } from "./place-keyword-fields";
import { DEBOUNCE_MS } from "./use-debounced-json";

const requested: string[] = [];
let mounted: Mounted | undefined;

function fakeFetch(url: string) {
  requested.push(url);
  const body = url.startsWith("/api/pages/count")
    ? { pageCount: 0, contributionCount: 18, reportCount: 0 }
    : {
        suggestions: [
          {
            word: "educaton",
            pageCount: 0,
            contributionCount: 18,
            reportCount: 0,
          },
        ],
      };
  return Promise.resolve({ ok: true, json: async () => body });
}

async function settle() {
  await act(() => vi.advanceTimersByTimeAsync(DEBOUNCE_MS));
}

function exactField() {
  return mounted?.container.querySelector('input[name="exact"]');
}

function fields(initialExact: boolean) {
  return (
    <PlaceKeywordFields
      id="t"
      initialPlace={null}
      initialPlaceText=""
      initialKeyword="educaton"
      initialSource="all"
      initialExact={initialExact}
    />
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", vi.fn(fakeFetch));
  requested.length = 0;
});

afterEach(() => {
  if (mounted !== undefined) unmount(mounted);
  mounted = undefined;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("PlaceKeywordFields, recherche exacte", () => {
  it("garde `exact` et son compte tant que le mot-clé ne change pas", async () => {
    mounted = await mount(fields(true));
    await settle();
    await settle();

    expect(exactField()?.getAttribute("value")).toBe("1");
    expect(requested).toContain("/api/pages/count?q=educaton&exact=1");
  });

  it("repart sans `exact` dès qu'un autre mot-clé est saisi", async () => {
    mounted = await mount(fields(true));
    const keyword = mounted.container.querySelector("#t-keyword");
    if (!(keyword instanceof HTMLInputElement)) throw new Error("champ absent");

    await typeInto(keyword, "retrite");

    expect(exactField()).toBeNull();
  });

  it("n'envoie pas `exact` depuis une recherche corrigée, ni sans JavaScript", async () => {
    mounted = await mount(fields(false));
    expect(exactField()).toBeNull();

    expect(await renderToHtml(fields(true))).not.toContain('name="exact"');
  });
});
