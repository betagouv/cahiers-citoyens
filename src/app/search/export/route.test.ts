import { beforeEach, expect, it, vi } from "vitest";
import { findPlace } from "@/lib/page-search/find-place";
import { listPlaceNotebooks } from "@/lib/page-search/place-notebooks";
import { listReaderPages } from "@/lib/page-search/reader-pages";
import { GET } from "./route";

vi.mock("@/lib/page-search/searched-keyword", () => ({
  searchedKeyword: async (keyword: string, exact: boolean) =>
    keyword === "educaton" && !exact ? "éducation" : keyword,
}));
vi.mock("@/lib/page-search/find-place", () => ({ findPlace: vi.fn() }));
vi.mock("@/lib/page-search/place-notebooks", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/lib/page-search/place-notebooks")
  >()),
  listPlaceNotebooks: vi.fn(),
}));
vi.mock("@/lib/page-search/reader-pages", () => ({ listReaderPages: vi.fn() }));

const pontarlier = { kind: "municipality", code: "25462" } as const;

beforeEach(() => {
  vi.mocked(findPlace).mockReset();
  vi.mocked(findPlace).mockResolvedValue({
    codes: pontarlier,
    label: "Pontarlier (25)",
    displayName: "Pontarlier (25)",
    pageCount: 24,
  });
  vi.mocked(listPlaceNotebooks).mockResolvedValue([
    {
      id: "CC_A",
      label: "Cahier 1",
      pageCount: 1,
      departmentName: "Doubs",
      departmentCode: "25",
    },
  ]);
  vi.mocked(listReaderPages).mockReset();
  vi.mocked(listReaderPages).mockResolvedValue([
    { notebookId: "CC_A", number: 1, text: "Le texte" },
  ]);
});

function get(query: string) {
  return GET(new Request(`http://localhost/search/export?${query}`));
}

it("télécharge les pages de la commune en texte", async () => {
  const response = await get("place=25462&q=retraite&notebook=CC_A");

  expect(listPlaceNotebooks).toHaveBeenCalledWith(pontarlier, "retraite");
  expect(listReaderPages).toHaveBeenCalledWith({
    place: pontarlier,
    keyword: "retraite",
    notebookId: "CC_A",
  });
  expect(response.headers.get("content-type")).toBe(
    "text/plain; charset=utf-8",
  );
  expect(response.headers.get("content-disposition")).toBe(
    'attachment; filename="cahiers-citoyens-25462.txt"',
  );
  expect(response.headers.get("cache-control")).toBe("no-store");
  const text = await response.text();
  expect(text).toContain("Cahiers citoyens de Pontarlier (25)");
  expect(text).toContain("Cahier 1, page 1 (CC_A)\n\nLe texte");
});

it("ignore un cahier qui n'est pas de la commune", async () => {
  await get("place=25462&notebook=CC_Z");

  expect(listReaderPages).toHaveBeenCalledWith({
    place: pontarlier,
    keyword: "",
    notebookId: "",
  });
});

it("télécharge les pages d'un département", async () => {
  const creuse = { kind: "departments", codes: ["23"] } as const;
  vi.mocked(findPlace).mockResolvedValue({
    codes: creuse,
    label: "Creuse (23)",
    displayName: "Creuse (23)",
    pageCount: 28,
  });

  const response = await get("place=23");

  expect(listReaderPages).toHaveBeenCalledWith({
    place: creuse,
    keyword: "",
    notebookId: "",
  });
  expect(response.headers.get("content-disposition")).toBe(
    'attachment; filename="cahiers-citoyens-23.txt"',
  );
});

it("refuse un lieu illisible", async () => {
  expect((await get("place=nulle-part")).status).toBe(400);
  expect(findPlace).not.toHaveBeenCalled();
});

it("répond 404 pour un lieu inconnu", async () => {
  vi.mocked(findPlace).mockResolvedValue(undefined);

  const response = await get("place=99999");

  expect(response.status).toBe(404);
  expect(listReaderPages).not.toHaveBeenCalled();
});

it("exporte les pages du mot corrigé, ou de la saisie avec `exact=1`", async () => {
  await get("place=25462&q=educaton");
  expect(listReaderPages).toHaveBeenLastCalledWith({
    place: pontarlier,
    keyword: "éducation",
    notebookId: "",
  });

  await get("place=25462&q=educaton&exact=1");
  expect(listReaderPages).toHaveBeenLastCalledWith({
    place: pontarlier,
    keyword: "educaton",
    notebookId: "",
  });
});
