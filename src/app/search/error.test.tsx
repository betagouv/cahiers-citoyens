// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { type Mounted, click, mount, unmount } from "@/test/dom";
import SearchError from "./error";

const navigation = vi.hoisted(() => ({ query: "" }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(navigation.query),
}));
vi.mock("next/form", () => ({
  default: ({ children }: { children: React.ReactNode }) => (
    <form>{children}</form>
  ),
}));

const retry = vi.fn();
const reset = vi.fn();
let mounted: Mounted;

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: false })),
  );
  retry.mockReset();
  reset.mockReset();
});

afterEach(() => {
  unmount(mounted);
  vi.unstubAllGlobals();
});

async function open(query: string) {
  navigation.query = query;
  mounted = await mount(<SearchError retry={retry} reset={reset} />);
}

function values() {
  return [...mounted.container.querySelectorAll("input")].map(
    (input) => `${input.name}=${input.value}`,
  );
}

it("garde tous les critères de l'URL dans le formulaire et relance", async () => {
  await open("place=42&q=eau&source=debate&theme=transition-ecologique");

  expect(values()).toEqual([
    "place=42",
    "q=eau",
    "source=debate",
    "theme=transition-ecologique",
  ]);
  const button = mounted.container.querySelector("[role=alert] button");
  if (button === null) throw new Error("bouton absent");
  await click(button);
  expect(retry).toHaveBeenCalledOnce();
  expect(reset).not.toHaveBeenCalled();
});

it.each([
  ["q=m%C3%A9decin", "médecin"],
  ["in=eau", ""],
])("garde la question de %s dans sa barre", async (query, question) => {
  await open(query);

  expect(values()).toEqual([`q=${question}`]);
});

it("laisse la place à une autre recherche lancée d'ici", async () => {
  await open("place=42");

  navigation.query = "place=25";
  await act(async () => {
    mounted.root.render(<SearchError retry={retry} reset={reset} />);
    await Promise.resolve();
  });

  expect(reset).toHaveBeenCalledOnce();
});
