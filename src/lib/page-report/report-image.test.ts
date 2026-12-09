import { describe, expect, it, vi } from "vitest";
import type { Notebook } from "@/lib/notebooks";
import type { PageImage } from "@/lib/page-image";
import type { StoredObject } from "@/lib/s3-storage";
import { type LoadReportImageDeps, loadReportImage } from "./report-image";

const NOTEBOOK: Notebook = {
  id: "CC_A",
  onlineVersion: 2,
  municipalityName: null,
  departmentName: null,
  departmentCode: null,
  pages: [
    { number: 1, width: 600, height: 900, text: "" },
    { number: 3, width: 800, height: 1200, text: "" },
  ],
};

const PAGE_IMAGE: PageImage = {
  key: "notebooks/CC_A/v2/3.jpg",
  contentType: "image/jpeg",
};

function stored(bytes: number[]): StoredObject {
  return {
    body: new Blob([new Uint8Array(bytes)]).stream(),
    contentLength: bytes.length,
    etag: undefined,
  };
}

function setup(overrides: Partial<LoadReportImageDeps> = {}) {
  const deps: LoadReportImageDeps = {
    getNotebook: vi.fn(() => Promise.resolve(NOTEBOOK)),
    getPageImage: vi.fn(() => Promise.resolve(PAGE_IMAGE)),
    openObject: vi.fn(() => Promise.resolve(stored([1, 2, 3]))),
    ...overrides,
  };
  return deps;
}

describe("loadReportImage", () => {
  it("lit l'image en ligne de la page, avec ses dimensions", async () => {
    const deps = setup();

    await expect(loadReportImage("CC_A", 3, deps)).resolves.toEqual({
      bytes: new Uint8Array([1, 2, 3]),
      contentType: "image/jpeg",
      width: 800,
      height: 1200,
    });
    expect(deps.getNotebook).toHaveBeenCalledWith("CC_A");
    expect(deps.getPageImage).toHaveBeenCalledWith("CC_A", {
      page: 3,
      version: 2,
    });
    expect(deps.openObject).toHaveBeenCalledWith(
      "notebooks/CC_A/v2/3.jpg",
      expect.any(AbortSignal),
    );
  });

  it("renvoie undefined pour un cahier non publié", async () => {
    const deps = setup({ getNotebook: () => Promise.resolve(undefined) });

    await expect(loadReportImage("CC_A", 3, deps)).resolves.toBeUndefined();
    expect(deps.getPageImage).not.toHaveBeenCalled();
  });

  it("renvoie undefined pour un cahier sans version en ligne", async () => {
    const deps = setup({
      getNotebook: () =>
        Promise.resolve({ ...NOTEBOOK, onlineVersion: null, pages: [] }),
    });

    await expect(loadReportImage("CC_A", 3, deps)).resolves.toBeUndefined();
    expect(deps.getPageImage).not.toHaveBeenCalled();
  });

  it("renvoie undefined pour une page absente du cahier", async () => {
    const deps = setup();

    await expect(loadReportImage("CC_A", 2, deps)).resolves.toBeUndefined();
    expect(deps.getPageImage).not.toHaveBeenCalled();
  });

  it("renvoie undefined sans image en base", async () => {
    const deps = setup({ getPageImage: () => Promise.resolve(undefined) });

    await expect(loadReportImage("CC_A", 3, deps)).resolves.toBeUndefined();
    expect(deps.openObject).not.toHaveBeenCalled();
  });

  it("renvoie undefined quand l'objet manque dans le bucket", async () => {
    const deps = setup({ openObject: () => Promise.resolve(undefined) });

    await expect(loadReportImage("CC_A", 3, deps)).resolves.toBeUndefined();
  });
});
