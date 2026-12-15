// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DebateFilters } from "@/lib/debate-search/debate-filters";
import type { SearchSource } from "@/lib/page-search/search-source";
import { type Mounted, click, mount, unmount } from "@/test/dom";
import { renderToHtml } from "@/test/render";
import { PlaceKeywordFields } from "./place-keyword-fields";
import { DEBOUNCE_MS } from "./use-debounced-json";

const requested: string[] = [];
const submitted: string[] = [];
let mounted: Mounted | undefined;

function fakeFetch(url: string) {
  requested.push(url);
  return Promise.resolve({
    ok: true,
    json: async () => ({ pageCount: 0, contributionCount: 175 }),
  });
}

function onSubmit(event: React.FormEvent<HTMLFormElement>) {
  event.preventDefault();
  const params = new URLSearchParams();
  for (const [name, value] of new FormData(event.currentTarget)) {
    params.append(name, String(value));
  }
  submitted.push(params.toString());
}

function form(
  initialSource: SearchSource,
  initialFilters?: DebateFilters,
  withPlace = true,
) {
  return (
    <form onSubmit={onSubmit}>
      <PlaceKeywordFields
        id="t"
        initialPlace={
          withPlace ? { code: "42", label: "Loire (42)", pageCount: 0 } : null
        }
        initialPlaceText=""
        initialKeyword=""
        initialSource={initialSource}
        initialFilters={initialFilters}
      />
    </form>
  );
}

function find(selector: string) {
  return mounted?.container.querySelector(selector) ?? null;
}

async function choose(field: string, label: string) {
  const box = find(`#t-${field}`);
  if (box === null) throw new Error(`${field} absent`);
  await click(box);
  const option = [
    ...(mounted?.container.querySelectorAll(
      `#t-${field}-listbox [role=option]`,
    ) ?? []),
  ].find((element) => element.textContent === label);
  if (option === undefined) throw new Error(`${label} absent`);
  await click(option);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", vi.fn(fakeFetch));
  requested.length = 0;
  submitted.length = 0;
});

afterEach(() => {
  if (mounted !== undefined) unmount(mounted);
  mounted = undefined;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("PlaceKeywordFields, sous-filtres du Grand Débat", () => {
  it("ne montre thème et format que pour le Grand Débat", async () => {
    mounted = await mount(form("all", undefined, false));
    expect(find("#t-theme")).toBeNull();
    expect(find("#t-format")).toBeNull();

    await choose("source", "Grand Débat");

    expect(find("#t-theme")?.textContent).toBe("Tous les thèmes");
    const formats = mounted.container.querySelectorAll(
      "#t-format-listbox [role=option]",
    );
    expect([...formats].map((option) => option.textContent)).toEqual([
      "Tous les formats",
      "Contribution libre",
      "Compte rendu de réunion locale",
    ]);
    expect(submitted).toEqual([]);
  });

  it("relance la recherche avec le thème, puis le format", async () => {
    mounted = await mount(form("debate"));

    await choose("theme", "La transition écologique");
    await choose("format", "Contribution libre");
    await choose("theme", "Tous les thèmes");

    expect(submitted).toEqual([
      "place=42&q=&source=debate&theme=transition-ecologique",
      "place=42&q=&source=debate&theme=transition-ecologique&format=contribution-libre",
      "place=42&q=&source=debate&format=contribution-libre",
    ]);
  });

  it("lance la recherche par un thème seul, et la relance en le retirant", async () => {
    mounted = await mount(form("debate", undefined, false));

    await choose("theme", "La transition écologique");
    await act(() => vi.advanceTimersByTimeAsync(DEBOUNCE_MS));
    expect(requested).toEqual([
      "/api/pages/count?source=debate&theme=transition-ecologique",
    ]);
    expect(find('button[type="submit"]')?.textContent).toBe(
      "Voir les 175 contributions",
    );
    await choose("theme", "Tous les thèmes");
    await choose("format", "Contribution libre");
    await choose("source", "Cahiers citoyens");

    expect(submitted).toEqual([
      "place=&q=&source=debate&theme=transition-ecologique",
      "place=&q=&source=debate",
      "place=&q=&source=debate&format=contribution-libre",
      "place=&q=&source=notebooks&format=contribution-libre",
    ]);
  });

  it("compte les résultats filtrés sur le bouton", async () => {
    mounted = await mount(
      form("debate", {
        theme: "state_and_public_services",
        format: "local_meeting_report",
      }),
    );
    await act(() => vi.advanceTimersByTimeAsync(DEBOUNCE_MS));

    expect(requested).toEqual([
      "/api/pages/count?place=42&source=debate&theme=etat-et-services-publics&format=compte-rendu-de-reunion",
    ]);
    expect(find('button[type="submit"]')?.textContent).toBe(
      "Voir les 175 contributions",
    );
  });

  it("envoie encore les filtres en quittant le Grand Débat, pour que la page le dise", async () => {
    mounted = await mount(form("debate", { theme: "ecological_transition" }));

    await choose("source", "Cahiers citoyens");

    expect(find("#t-theme")).toBeNull();
    expect(submitted).toEqual([
      "place=42&q=&source=notebooks&theme=transition-ecologique",
    ]);
  });

  it("ne compte pas par thème une autre source", async () => {
    mounted = await mount(form("debate", { theme: "ecological_transition" }));
    await choose("source", "Toutes les sources");
    await act(() => vi.advanceTimersByTimeAsync(DEBOUNCE_MS));

    expect(requested.at(-1)).toBe("/api/pages/count?place=42");
  });

  it("rend des select natifs préremplis sans JavaScript", async () => {
    const html = await renderToHtml(
      form("debate", { theme: "ecological_transition" }),
    );

    expect(html).toMatch(/<select[^>]*id="t-theme"[^>]*name="theme"/);
    expect(html).toContain(
      '<option value="transition-ecologique" selected="">La transition écologique</option>',
    );
    expect(html).toMatch(/<select[^>]*id="t-format"[^>]*name="format"/);
    expect(html).toContain('<option value="" selected="">Tous les formats');
  });
});
