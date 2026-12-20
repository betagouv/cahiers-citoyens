// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type Mounted,
  click,
  mount,
  press,
  typeInto,
  unmount,
} from "@/test/dom";
import { formatNumber } from "@/lib/format";
import { PlaceKeywordFields } from "./place-keyword-fields";
import { DEBOUNCE_MS } from "./use-debounced-json";

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: string }) => (
    <a href={href}>{children}</a>
  ),
}));

const routes = new Map<string, unknown>();
const requested: string[] = [];

function fakeFetch(url: string) {
  requested.push(url);
  const path = url.split("?")[0];
  if (!routes.has(path)) return Promise.resolve({ ok: false });
  return Promise.resolve({ ok: true, json: async () => routes.get(path) });
}

let mounted: Mounted;

function keyword() {
  const element = mounted.container.querySelector("#t-keyword");
  if (!(element instanceof HTMLInputElement)) throw new Error("mot-clé absent");
  return element;
}

function place() {
  const element = mounted.container.querySelector("#t-place");
  if (!(element instanceof HTMLInputElement)) throw new Error("lieu absent");
  return element;
}

function button(title: string) {
  const element = mounted.container.querySelector(`button[title="${title}"]`);
  if (element === null) throw new Error(`${title} absent`);
  return element;
}

function text(selector: string) {
  return mounted.container.querySelector(selector)?.textContent;
}

async function settle() {
  await act(() => vi.advanceTimersByTimeAsync(DEBOUNCE_MS));
}

// Ce que le formulaire envoie, à chaque envoi.
const submitted: Record<string, string>[] = [];

function onSubmit(event: React.FormEvent<HTMLFormElement>) {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  submitted.push(
    Object.fromEntries(
      [...data.entries()].map(([name, value]) => [name, String(value)]),
    ),
  );
}

function render(
  initialSource: "all" | "contributions" | "reports",
  withPlace = true,
) {
  return mount(
    <form onSubmit={onSubmit}>
      <PlaceKeywordFields
        id="t"
        initialPlace={
          withPlace
            ? { code: "38544", label: "Vienne (38)", pageCount: 0 }
            : null
        }
        initialPlaceText=""
        initialKeyword=""
        initialSource={initialSource}
      />
    </form>,
  );
}

async function chooseSource(label: string) {
  const source = mounted.container.querySelector("#t-source");
  if (source === null) throw new Error("source absente");
  await click(source);
  const option = [
    ...mounted.container.querySelectorAll("#t-source-listbox [role=option]"),
  ].find((element) => element.textContent === label);
  if (option === undefined) throw new Error("option absente");
  await click(option);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", vi.fn(fakeFetch));
  routes.clear();
  requested.length = 0;
  submitted.length = 0;
  routes.set("/api/suggestions/words", {
    suggestions: [
      { word: "débat", pageCount: 0, contributionCount: 41, reportCount: 0 },
    ],
  });
  routes.set("/api/pages/count", {
    pageCount: 0,
    contributionCount: 453,
    reportCount: 0,
  });
});

afterEach(() => {
  unmount(mounted);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("PlaceKeywordFields, selon la source", () => {
  it("compte les contributions d'un lieu seul, toutes sources", async () => {
    mounted = await render("all");
    await settle();

    expect(requested).toEqual(["/api/pages/count?place=38544"]);
    expect(text('button[type="submit"]')).toBe("Voir les 453 contributions");
  });

  it("propose les mots des contributions et les compte", async () => {
    mounted = await render("contributions");
    await typeInto(keyword(), "déba");
    await settle();

    expect(requested).toContain(
      "/api/suggestions/words?q=d%C3%A9ba&place=38544&source=contributions",
    );
    expect(text("#t-keyword-listbox")).toContain("débat, 41 contributions");
  });

  it("dit qu'aucun mot des contributions ne commence ainsi", async () => {
    routes.set("/api/suggestions/words", { suggestions: [] });
    mounted = await render("contributions");
    await typeInto(keyword(), "zzz");
    await settle();

    expect(mounted.container.textContent).toContain(
      "Aucun mot des contributions en ligne du Grand Débat ne commence ainsi.",
    );
    expect(mounted.container.textContent).toContain(
      "présents dans les contributions en ligne du Grand Débat",
    );
  });

  it("ne propose et ne compte que les comptes rendus en source comptes rendus", async () => {
    const counts = { pageCount: 0, contributionCount: 0, reportCount: 1 };
    routes.set("/api/suggestions/places", {
      suggestions: [
        {
          kind: "municipality",
          code: "02789",
          name: "Vervins",
          departmentCode: "02",
          departmentName: "Aisne",
          ...counts,
          pageCount: 9,
          contributionCount: 24,
        },
      ],
    });
    routes.set("/api/suggestions/words", {
      suggestions: [{ word: "débat", ...counts }],
    });
    routes.set("/api/pages/count", { ...counts, reportCount: 12 });
    mounted = await render("reports", false);
    await typeInto(place(), "verv");
    await settle();

    expect(text("#t-place-listbox")).toContain("Aisne (02), 1 compte rendu");
    await press(place(), "ArrowDown");
    await press(place(), "Enter");
    await settle();
    expect(text('button[type="submit"]')).toBe("Voir les 12 comptes rendus");

    await typeInto(keyword(), "déba");
    await settle();
    expect(requested).toContain(
      "/api/suggestions/words?q=d%C3%A9ba&place=02789&source=reports",
    );
    expect(text("#t-keyword-listbox")).toContain("débat, 1 compte rendu");
  });

  it("relance la recherche quand la source change", async () => {
    mounted = await render("all");
    await settle();

    await chooseSource("Toutes les sources");
    expect(submitted).toEqual([]);
    await chooseSource("Contributions en ligne");

    expect(submitted).toEqual([
      { place: "38544", q: "", source: "contributions" },
    ]);
  });

  it("garde le choix de source sans rien envoyer d'un formulaire vide", async () => {
    mounted = await render("all", false);
    await chooseSource("Contributions en ligne");
    await settle();

    expect(submitted).toEqual([]);
    expect(
      mounted.container
        .querySelector('input[type="hidden"][name="source"]')
        ?.getAttribute("value"),
    ).toBe("contributions");
  });

  it("lance la recherche au choix d'un mot proposé", async () => {
    mounted = await render("contributions");
    await typeInto(keyword(), "déba");
    await settle();

    const option = mounted.container.querySelector(
      "#t-keyword-listbox [role=option]",
    );
    if (option === null) throw new Error("mot absent");
    await click(option);

    expect(submitted).toEqual([
      { place: "38544", q: "débat", source: "contributions" },
    ]);
  });

  it("relance la recherche quand on efface le lieu d'une page de résultats", async () => {
    mounted = await render("all");
    await settle();

    await click(button("Effacer le lieu"));

    expect(submitted).toEqual([{ place: "", q: "", source: "all" }]);
  });

  it("efface le mot-clé sans rien envoyer depuis l'accueil", async () => {
    mounted = await render("all", false);
    await typeInto(keyword(), "déba");
    await settle();

    await click(button("Effacer le mot-clé"));

    expect(submitted).toEqual([]);
    expect(keyword().value).toBe("");
  });

  it("montre les pages et les contributions de chaque lieu proposé", async () => {
    routes.set("/api/suggestions/places", {
      suggestions: [
        {
          kind: "department",
          code: "76",
          name: "Seine-Maritime",
          departmentCode: "76",
          departmentName: "Seine-Maritime",
          pageCount: 17,
          contributionCount: 7951,
          reportCount: 12,
        },
        {
          kind: "municipality",
          code: "57647",
          name: "Seingbouse",
          departmentCode: "57",
          departmentName: "Moselle",
          pageCount: 0,
          contributionCount: 0,
          reportCount: 0,
        },
      ],
    });
    mounted = await render("all", false);
    await typeInto(place(), "sein");
    await settle();

    const options = [
      ...mounted.container.querySelectorAll("#t-place-listbox [role=option]"),
    ].map((option) => option.textContent);
    expect(options[0]).toContain(
      `17 pages, ${formatNumber(7951)} contributions, 12 comptes rendus`,
    );
    expect(options[1]).toContain("À venir");
  });

  it("propose une ancienne commune et envoie son code de 2019", async () => {
    routes.set("/api/suggestions/places", {
      suggestions: [
        {
          kind: "formerMunicipality",
          code: "01039",
          name: "Béon",
          departmentCode: "01",
          departmentName: "Ain",
          pageCount: 3,
          contributionCount: 0,
          reportCount: 0,
          currentName: "Culoz-Béon",
        },
      ],
    });
    routes.set("/api/pages/count", {
      pageCount: 3,
      contributionCount: 0,
      reportCount: 0,
    });
    mounted = await render("all", false);
    await typeInto(place(), "béon");
    await settle();

    const [option] = mounted.container.querySelectorAll(
      '#t-place-listbox [role="option"]',
    );
    expect(option.textContent).toBe(
      "Béon, Ancienne commune · Ain (01) · aujourd’hui Culoz-Béon, 3 pages",
    );
    await press(place(), "ArrowDown");
    await press(place(), "Enter");

    expect(place().value).toBe("Béon (01)");
    const hidden = mounted.container.querySelector(
      'input[type="hidden"][name="place"]',
    );
    expect(hidden?.getAttribute("value")).toBe("01039");
    await settle();
    expect(text('button[type="submit"]')).toBe("Voir les 3 pages");
  });
});
