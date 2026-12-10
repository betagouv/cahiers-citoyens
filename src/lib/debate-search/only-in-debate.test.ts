import { beforeEach, expect, it, vi } from "vitest";
import { countPages } from "@/lib/page-search/count-pages";
import { countContributions } from "./list-contributions";
import { onlyInDebate } from "./only-in-debate";

vi.mock("@/lib/page-search/count-pages", () => ({ countPages: vi.fn() }));
vi.mock("./list-contributions", () => ({ countContributions: vi.fn() }));

const loiret = { kind: "departments", codes: ["45"] } as const;

beforeEach(() => {
  vi.mocked(countPages).mockReset();
  vi.mocked(countContributions).mockReset();
});

it("vaut vrai quand seules des contributions contiennent le mot", async () => {
  vi.mocked(countPages).mockResolvedValue(0);
  vi.mocked(countContributions).mockResolvedValue(1443);

  await expect(onlyInDebate(loiret, "revoir")).resolves.toBe(true);
  expect(countPages).toHaveBeenCalledWith(loiret, "revoir");
});

it.each([
  [3, 1443],
  [0, 0],
])(
  "vaut faux avec %i pages et %i contributions",
  async (pages, contributions) => {
    vi.mocked(countPages).mockResolvedValue(pages);
    vi.mocked(countContributions).mockResolvedValue(contributions);

    await expect(onlyInDebate(loiret, "revoir")).resolves.toBe(false);
  },
);

it("vaut faux sans mot-clé, sans rien compter", async () => {
  await expect(onlyInDebate(loiret, "")).resolves.toBe(false);
  expect(countPages).not.toHaveBeenCalled();
});
